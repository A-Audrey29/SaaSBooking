"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq, isNull, and, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { requireRole } from "@/server/context/server-context";
import { updateTicketSlotStatut } from "@/server/mutations/ticket-slot";
import { logAudit } from "@/server/queries/audit";
import { getWorkshopForCentre } from "@/server/queries/session-group";
import { getProviderById } from "@/server/queries/provider";
import { sendAssignmentEmail } from "@/server/emails/send-assignment";
import { getProvidersBusyIntervals } from "@/server/queries/directory-booking";
import { findMetierMismatch } from "./provider-filter";
import { TRAVEL_BUFFER_MS, findBusyBooking } from "@/server/lib/interval";

const CartSlotSchema = z.object({
  // En mode "new", ticketSlotId est le nom du métier (providerRole) car pas encore en DB
  ticketSlotId: z.string(),
  providerId: z.string().uuid(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  // Présent uniquement en mode "new"
  providerRole: z.string().optional(),
});

const NewSessionParamsSchema = z.object({
  workshopId: z.string().uuid(),
  workshopRoleGroupId: z.string().uuid(),
  checkedSlotIds: z.array(z.string().uuid()).min(1),
  nom: z.string().min(1).max(200),
  sessionNumber: z.number().int().min(1),
  seanceNumber: z.number().int().min(1),
  notes: z.string().optional(),
});

const SendCartRequestsSchema = z.union([
  // Mode "existing" : session_group déjà en DB
  z.object({
    mode: z.literal("existing"),
    sessionGroupId: z.string().uuid(),
    slots: z.array(CartSlotSchema).min(1),
  }),
  // Mode "new" : création différée — tout se crée à l'envoi
  z.object({
    mode: z.literal("new"),
    newSessionParams: NewSessionParamsSchema,
    slots: z.array(CartSlotSchema).min(1),
  }),
]);

type SendCartInput = z.infer<typeof SendCartRequestsSchema>;
type ActionResult = { ok: true; sessionGroupId: string } | { ok: false; error: string };

/**
 * Finalise le panier du référent.
 *
 * Mode "existing" : session_group existe déjà — fixe dates + passe pending.
 * Mode "new"      : crée session_group + occurrence + ticket_slots + passe pending
 *                   en une transaction atomique.
 */
export async function sendCartRequests(input: SendCartInput): Promise<ActionResult> {
  try {
    const ctx = await requireRole("referent");
    if (!ctx.centreId) return { ok: false, error: "Compte sans centre associé" };

    const parsed = SendCartRequestsSchema.parse(input);

    // Toutes les slots doivent partager le même créneau
    const uniqueStarts = new Set(parsed.slots.map((s) => s.startAt.getTime()));
    if (uniqueStarts.size > 1) {
      return { ok: false, error: "Tous les prestataires doivent être planifiés au même créneau" };
    }

    // Hard check, server side: each provider must practise the métier of the role they are booked
    // for (the calendar only offers those, but the request can be forged).
    const mismatch = findMetierMismatch(await withRequestedRoles(parsed), await getMetierByProvider(parsed.slots));
    if (mismatch) {
      return { ok: false, error: "Ce prestataire n'exerce pas le métier demandé pour cette séance." };
    }

    // Lock the providers' rows, then check availability and write, all before releasing the lock.
    // Two centres sending the same provider at the same moment are serialised: the second one
    // waits here, then sees the first booking and is refused. Rows are locked in id order so
    // two carts with the same providers can never deadlock. Same lock as directory confirmation.
    return await db.transaction(async (lockTx) => {
      await lockTx
        .select({ id: schema.provider.id })
        .from(schema.provider)
        .where(inArray(schema.provider.id, [...new Set(parsed.slots.map((s) => s.providerId))]))
        .orderBy(schema.provider.id)
        // "no key update", not "update": the writes below go through other connections whose
        // foreign key to provider needs a key-share lock, which "update" would block forever.
        .for("no key update");

      // Hard check, server side: the calendar greys out busy providers, but its data can be
      // stale (another centre booked meanwhile). Refuse before writing anything.
      const busyByProvider = await getProvidersBusyIntervals(
        parsed.slots.map((s) => s.providerId),
        new Date(Math.min(...parsed.slots.map((s) => s.startAt.getTime())) - TRAVEL_BUFFER_MS),
        new Date(Math.max(...parsed.slots.map((s) => s.endAt.getTime())) + TRAVEL_BUFFER_MS),
        lockTx
      );
      const busySlot = findBusyBooking(parsed.slots, busyByProvider);
      if (busySlot) {
        const provider = await getProviderById(busySlot.providerId);
        return {
          ok: false as const,
          error: `${provider?.nom ?? "Ce prestataire"} est déjà pris sur ce créneau (30 min de trajet comprises). Choisissez un autre prestataire ou un autre horaire.`,
        };
      }

      return parsed.mode === "new"
        ? await handleNewSession(parsed, ctx)
        : await handleExistingSession(parsed, ctx);
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erreur inconnue" };
  }
}

// ── Métier guard helpers ──────────────────────────────────────────────────────

/** providerId → métier name, for the (non-deleted) providers of the cart. */
async function getMetierByProvider(slots: SendCartInput["slots"]): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: schema.provider.id, metierNom: schema.metier.nom })
    .from(schema.provider)
    .innerJoin(schema.metier, eq(schema.provider.metierId, schema.metier.id))
    .where(
      and(
        inArray(schema.provider.id, [...new Set(slots.map((s) => s.providerId))]),
        isNull(schema.provider.deletedAt)
      )
    );
  return new Map(rows.map((r) => [r.id, r.metierNom]));
}

/**
 * Role (métier name) each cart slot is booked for.
 * New session: sent by the client, and matched against the workshop roles in handleNewSession.
 * Existing session: read from the ticket_slot in DB (ids that are not UUIDs are left to the
 * existing-session loop, which ignores unknown slots).
 */
async function withRequestedRoles(parsed: SendCartInput) {
  if (parsed.mode === "new") {
    return parsed.slots.map((s) => ({ providerId: s.providerId, role: s.providerRole ?? "" }));
  }
  const ids = parsed.slots.map((s) => s.ticketSlotId).filter((id) => z.string().uuid().safeParse(id).success);
  const rows = ids.length
    ? await db
        .select({ id: schema.ticketSlot.id, role: schema.ticketSlot.providerRole })
        .from(schema.ticketSlot)
        .where(inArray(schema.ticketSlot.id, ids))
    : [];
  const roleById = new Map(rows.map((r) => [r.id, r.role]));
  return parsed.slots
    .filter((s) => roleById.has(s.ticketSlotId))
    .map((s) => ({ providerId: s.providerId, role: roleById.get(s.ticketSlotId)! }));
}

// ── Mode "existing" ───────────────────────────────────────────────────────────

async function handleExistingSession(
  parsed: Extract<SendCartInput, { mode: "existing" }>,
  ctx: Awaited<ReturnType<typeof requireRole>>
): Promise<ActionResult> {
  const { sessionGroupId, slots } = parsed;

  const [sg] = await db
    .select({ centreId: schema.sessionGroup.centreId })
    .from(schema.sessionGroup)
    .where(eq(schema.sessionGroup.id, sessionGroupId));

  if (!sg) return { ok: false, error: "Séance introuvable" };
  if (sg.centreId !== ctx.centreId) return { ok: false, error: "Accès non autorisé" };

  for (const slot of slots) {
    const [chain] = await db
      .select({
        occurrenceId: schema.occurrence.id,
        occurrenceStatut: schema.occurrence.statut,
      })
      .from(schema.ticketSlot)
      .innerJoin(schema.ticket, eq(schema.ticketSlot.ticketId, schema.ticket.id))
      .innerJoin(schema.occurrence, eq(schema.ticket.occurrenceId, schema.occurrence.id))
      .where(eq(schema.ticketSlot.id, slot.ticketSlotId));

    if (!chain) continue;

    if (chain.occurrenceStatut !== "confirmed" && chain.occurrenceStatut !== "done") {
      await db
        .update(schema.occurrence)
        .set({ startAt: slot.startAt, endAt: slot.endAt, updatedAt: new Date() })
        .where(eq(schema.occurrence.id, chain.occurrenceId));
    }

    await updateTicketSlotStatut(
      { slotId: slot.ticketSlotId, newStatut: "pending", providerId: slot.providerId },
      ctx
    );

    // Email non-bloquant — échec n'annule pas l'action
    const [slotData] = await db
      .select({
        sessionNom: schema.sessionGroup.nom,
        centreName: schema.centre.nom,
        startAt: schema.occurrence.startAt,
      })
      .from(schema.ticketSlot)
      .innerJoin(schema.ticket, eq(schema.ticketSlot.ticketId, schema.ticket.id))
      .innerJoin(schema.occurrence, eq(schema.ticket.occurrenceId, schema.occurrence.id))
      .innerJoin(schema.sessionGroup, eq(schema.occurrence.sessionGroupId, schema.sessionGroup.id))
      .innerJoin(schema.centre, eq(schema.sessionGroup.centreId, schema.centre.id))
      .where(eq(schema.ticketSlot.id, slot.ticketSlotId));

    if (slotData) {
      const provider = await getProviderById(slot.providerId);
      if (provider) {
        await sendAssignmentEmail({
          to: provider.email,
          providerName: provider.nom,
          sessionNom: slotData.sessionNom,
          centreName: slotData.centreName,
          occurrenceDate: slotData.startAt,
        });
      }
    }
  }

  revalidatePath(`/app/sessions/${sessionGroupId}`);
  revalidatePath("/app/availability");
  return { ok: true, sessionGroupId };
}

// ── Mode "new" — création atomique + pending ──────────────────────────────────

async function handleNewSession(
  parsed: Extract<SendCartInput, { mode: "new" }>,
  ctx: Awaited<ReturnType<typeof requireRole>>
): Promise<ActionResult> {
  const { newSessionParams: np, slots } = parsed;

  // ctx.centreId vérifié non nul dans sendCartRequests.
  // null = atelier inexistant OU non autorisé pour ce centre (même message, pas de fuite d'info)
  const workshop = await getWorkshopForCentre(np.workshopId, ctx.centreId!);
  if (!workshop) return { ok: false, error: "Atelier introuvable" };

  // Charger les slots du groupe
  const roleSlots = await db
    .select({
      id: schema.workshopRoleSlot.id,
      isOptional: schema.workshopRoleSlot.isOptional,
      metierNom: schema.metier.nom,
    })
    .from(schema.workshopRoleSlot)
    .innerJoin(schema.metier, eq(schema.workshopRoleSlot.metierId, schema.metier.id))
    .where(
      and(
        eq(schema.workshopRoleSlot.workshopRoleGroupId, np.workshopRoleGroupId),
        isNull(schema.workshopRoleSlot.deletedAt)
      )
    );

  if (roleSlots.length === 0) return { ok: false, error: "Groupe de rôles introuvable ou vide" };

  const checkedSet = new Set(np.checkedSlotIds);
  const firstSlot = slots[0];

  const sessionGroupId = await db.transaction(async (tx) => {
    const [sg] = await tx
      .insert(schema.sessionGroup)
      .values({
        workshopId: np.workshopId,
        centreId: ctx.centreId!,
        nom: np.nom,
        sessionNumber: np.sessionNumber,
        seanceNumber: np.seanceNumber,
        notes: np.notes ?? null,
        createdBy: ctx.userId,
      })
      .returning({ id: schema.sessionGroup.id });

    const [occ] = await tx
      .insert(schema.occurrence)
      .values({
        sessionGroupId: sg.id,
        index: np.seanceNumber,
        statut: "planned",
        workshopRoleGroupId: np.workshopRoleGroupId,
        startAt: firstSlot.startAt,
        endAt: firstSlot.endAt,
      })
      .returning({ id: schema.occurrence.id });

    const [tkt] = await tx
      .insert(schema.ticket)
      .values({ occurrenceId: occ.id, statut: "empty" })
      .returning({ id: schema.ticket.id });

    // Créer les ticket_slots : cochés → empty puis pending, requis non-cochés → skipped
    const ticketSlotIds: { metierNom: string; id: string }[] = [];
    for (const rs of roleSlots) {
      const isChecked = checkedSet.has(rs.id);
      if (isChecked) {
        const [ts] = await tx
          .insert(schema.ticketSlot)
          .values({ ticketId: tkt.id, providerRole: rs.metierNom, workshopRoleSlotId: rs.id, statut: "empty" })
          .returning({ id: schema.ticketSlot.id });
        ticketSlotIds.push({ metierNom: rs.metierNom, id: ts.id });
      } else if (!rs.isOptional) {
        await tx.insert(schema.ticketSlot).values({
          ticketId: tkt.id,
          providerRole: rs.metierNom,
          workshopRoleSlotId: rs.id,
          statut: "skipped",
        });
      }
    }

    // Passer les slots sélectionnés en pending
    for (const slot of slots) {
      const ts = ticketSlotIds.find((t) => t.metierNom === slot.providerRole);
      if (!ts) continue;
      await tx
        .update(schema.ticketSlot)
        .set({ statut: "pending", providerId: slot.providerId, sentAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.ticketSlot.id, ts.id));
    }

    await logAudit(ctx, "create", "session_group", sg.id, null, {
      workshopId: np.workshopId,
      workshopRoleGroupId: np.workshopRoleGroupId,
      nom: np.nom,
      sessionNumber: np.sessionNumber,
      seanceNumber: np.seanceNumber,
    });

    return sg.id;
  });

  // Emails après commit — non-bloquants
  const [sgData] = await db
    .select({ sessionNom: schema.sessionGroup.nom, centreName: schema.centre.nom })
    .from(schema.sessionGroup)
    .innerJoin(schema.centre, eq(schema.sessionGroup.centreId, schema.centre.id))
    .where(eq(schema.sessionGroup.id, sessionGroupId));

  if (sgData) {
    const [occ] = await db
      .select({ startAt: schema.occurrence.startAt })
      .from(schema.occurrence)
      .where(eq(schema.occurrence.sessionGroupId, sessionGroupId));

    for (const slot of slots) {
      const provider = await getProviderById(slot.providerId);
      if (provider) {
        await sendAssignmentEmail({
          to: provider.email,
          providerName: provider.nom,
          sessionNom: sgData.sessionNom,
          centreName: sgData.centreName,
          occurrenceDate: occ?.startAt ?? null,
        });
      }
    }
  }

  revalidatePath("/app/sessions");
  revalidatePath("/app/availability");
  return { ok: true, sessionGroupId };
}
