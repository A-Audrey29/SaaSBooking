import "server-only";

import { eq, isNull, and, inArray, lte, gte, asc } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { TRAVEL_BUFFER_MS, widen } from "@/server/lib/interval";
import { getProvidersBusyIntervals } from "@/server/queries/directory-booking";

// ── Paramètres URL passés depuis le formulaire de création (mode "new") ───────

export interface NewSessionParams {
  workshopId: string;
  workshopRoleGroupId: string;
  checkedSlotIds: string[]; // ids des workshopRoleSlots cochés
  nom: string;
  sessionNumber: number;
  seanceNumber: number;
  notes?: string;
  metierNoms: string[]; // métiers des slots cochés
}

/**
 * Construit un SessionGroupCart synthétique (sans écriture DB) depuis les
 * paramètres URL transmis par le formulaire de création.
 * Retourne null si les params sont invalides ou le groupe introuvable.
 */
export async function buildSyntheticCart(
  params: NewSessionParams
): Promise<SessionGroupCart | null> {
  // Charger la durée de l'atelier
  const [ws] = await db
    .select({ durationMin: schema.workshop.durationMin })
    .from(schema.workshop)
    .where(and(eq(schema.workshop.id, params.workshopId), isNull(schema.workshop.deletedAt)));

  if (!ws) return null;

  // Charger les slots du groupe pour obtenir les noms de métier
  const slots = await db
    .select({
      id: schema.workshopRoleSlot.id,
      isOptional: schema.workshopRoleSlot.isOptional,
      metierNom: schema.metier.nom,
    })
    .from(schema.workshopRoleSlot)
    .innerJoin(schema.metier, eq(schema.workshopRoleSlot.metierId, schema.metier.id))
    .where(
      and(
        eq(schema.workshopRoleSlot.workshopRoleGroupId, params.workshopRoleGroupId),
        isNull(schema.workshopRoleSlot.deletedAt)
      )
    );

  if (slots.length === 0) return null;

  const checkedSet = new Set(params.checkedSlotIds);

  // Rôles requis = slots cochés (non-optionnels ou optionnels cochés intentionnellement)
  const requiredRoles = slots
    .filter((s) => checkedSet.has(s.id))
    .map((s) => s.metierNom);

  if (requiredRoles.length === 0) return null;

  // Une occurrence synthétique avec des ticket_slots virtuels (id = "" sentinel)
  const syntheticOccurrence: CartOccurrence = {
    occurrenceId: "",
    index: params.seanceNumber,
    statut: "planned",
    startAt: null,
    endAt: null,
    ticketSlots: slots
      .filter((s) => checkedSet.has(s.id))
      .map((s) => ({
        ticketSlotId: "", // pas encore en DB
        providerRole: s.metierNom,
        statut: "empty",
        providerId: null,
      })),
  };

  return {
    id: "", // sentinel : mode "new", pas encore en DB
    nom: params.nom,
    durationMin: ws.durationMin,
    occurrences: [syntheticOccurrence],
    requiredRoles,
    // Données de création portées pour sendCartRequests
    newSessionParams: params,
  };
}

export interface ProviderDispoRow {
  providerId: string;
  providerNom: string;
  metierNom: string;
  ville: string | null;
  availabilities: {
    id: string;
    startAt: Date;
    endAt: Date;
    kind: string;
  }[];
  /**
   * Intervalles bloqués = intervention déjà prise (CAP pending/confirmed, annuaire confirmé)
   * ±30 min de trajet. Grisage côté UI ; le blocage dur est refait côté serveur (sendCartRequests).
   */
  pendingIntervals: { startAt: Date; endAt: Date }[];
}

/**
 * Retourne tous les prestataires actifs filtrés optionnellement par noms de
 * métier, avec leurs disponibilités dans [from, to].
 *
 * En V1 les prestataires ne sont pas contraints à un centre : ils peuvent
 * opérer sur toute la Guadeloupe. On filtre uniquement par métier.
 */
export async function getProvidersDisposForCentre(
  _centreId: string,
  from: Date,
  to: Date,
  metierNoms?: string[]
): Promise<ProviderDispoRow[]> {
  // 1. Prestataires actifs, filtrés par métier si précisé
  const providerWhere = metierNoms && metierNoms.length > 0
    ? and(isNull(schema.provider.deletedAt), inArray(schema.metier.nom, metierNoms))
    : isNull(schema.provider.deletedAt);

  const providers = await db
    .select({
      providerId: schema.provider.id,
      providerNom: schema.provider.nom,
      metierNom: schema.metier.nom,
      ville: schema.provider.ville,
    })
    .from(schema.provider)
    .innerJoin(schema.metier, eq(schema.provider.metierId, schema.metier.id))
    .where(providerWhere)
    .orderBy(schema.metier.nom, schema.provider.nom);

  if (providers.length === 0) return [];

  const providerIds = providers.map((p) => p.providerId);

  // 2. Dispos dans la fenêtre [from, to]
  const dispos = await db
    .select({
      id: schema.providerAvailability.id,
      providerId: schema.providerAvailability.providerId,
      startAt: schema.providerAvailability.startAt,
      endAt: schema.providerAvailability.endAt,
      kind: schema.providerAvailability.kind,
    })
    .from(schema.providerAvailability)
    .where(
      and(
        inArray(schema.providerAvailability.providerId, providerIds),
        isNull(schema.providerAvailability.deletedAt),
        lte(schema.providerAvailability.startAt, to),
        gte(schema.providerAvailability.endAt, from)
      )
    )
    .orderBy(asc(schema.providerAvailability.startAt));

  // 3. Périodes où le prestataire est déjà pris (CAP pending/confirmed + annuaire confirmé),
  //    élargies de 30 min de trajet de chaque côté. Fenêtre élargie aussi, pour ne pas rater
  //    une intervention juste avant/après la semaine affichée.
  const busyByProvider = await getProvidersBusyIntervals(
    providerIds,
    new Date(from.getTime() - TRAVEL_BUFFER_MS),
    new Date(to.getTime() + TRAVEL_BUFFER_MS)
  );

  type DispoEntry = ProviderDispoRow["availabilities"][number];

  // 4. Assembler dispos par prestataire
  const disposByProvider = new Map<string, DispoEntry[]>();
  for (const d of dispos) {
    const list = disposByProvider.get(d.providerId) ?? [];
    list.push({ id: d.id, startAt: d.startAt, endAt: d.endAt, kind: d.kind });
    disposByProvider.set(d.providerId, list);
  }

  return providers.map((p) => ({
    providerId: p.providerId,
    providerNom: p.providerNom,
    metierNom: p.metierNom ?? "",
    ville: p.ville ?? null,
    availabilities: disposByProvider.get(p.providerId) ?? ([] as DispoEntry[]),
    pendingIntervals: (busyByProvider.get(p.providerId) ?? []).map((i) => widen(i)),
  }));
}

// ── Types panier ──────────────────────────────────────────────────────────────

export interface CartTicketSlot {
  ticketSlotId: string;
  providerRole: string; // = metierNom
  statut: string;
  providerId: string | null;
}

export interface CartOccurrence {
  occurrenceId: string;
  index: number;
  statut: string;
  startAt: Date | null;
  endAt: Date | null;
  ticketSlots: CartTicketSlot[];
}

export interface SessionGroupCart {
  id: string; // "" = mode new (pas encore en DB)
  nom: string;
  durationMin: number;
  occurrences: CartOccurrence[];
  /** Métiers distincts requis (providerRole non-skipped) */
  requiredRoles: string[];
  /** Présent uniquement en mode "new" — données pour créer la session_group à l'envoi */
  newSessionParams?: NewSessionParams;
}

/**
 * Charge le contexte d'une séance pour le panier du référent :
 * occurrences + ticket_slots actifs.
 * Si occurrenceId est fourni, requiredRoles sont calculés depuis cette occurrence.
 * Sinon, depuis la première occurrence sans date (comportement par défaut post-création).
 */
export async function getSessionGroupForCart(
  sessionGroupId: string,
  centreId: string,
  occurrenceId?: string
): Promise<SessionGroupCart | null> {
  const [sg] = await db
    .select({
      id: schema.sessionGroup.id,
      nom: schema.sessionGroup.nom,
      centreId: schema.sessionGroup.centreId,
      durationMin: schema.workshop.durationMin,
    })
    .from(schema.sessionGroup)
    .innerJoin(schema.workshop, eq(schema.sessionGroup.workshopId, schema.workshop.id))
    .where(and(eq(schema.sessionGroup.id, sessionGroupId), isNull(schema.sessionGroup.deletedAt)));

  if (!sg || sg.centreId !== centreId) return null;

  // Occurrences avec leurs tickets + slots
  const rows = await db
    .select({
      occurrenceId: schema.occurrence.id,
      occurrenceIndex: schema.occurrence.index,
      occurrenceStatut: schema.occurrence.statut,
      occurrenceStartAt: schema.occurrence.startAt,
      occurrenceEndAt: schema.occurrence.endAt,
      ticketSlotId: schema.ticketSlot.id,
      providerRole: schema.ticketSlot.providerRole,
      slotStatut: schema.ticketSlot.statut,
      slotProviderId: schema.ticketSlot.providerId,
    })
    .from(schema.occurrence)
    .innerJoin(
      schema.ticket,
      and(eq(schema.ticket.occurrenceId, schema.occurrence.id), isNull(schema.ticket.deletedAt))
    )
    .innerJoin(
      schema.ticketSlot,
      and(eq(schema.ticketSlot.ticketId, schema.ticket.id), isNull(schema.ticketSlot.deletedAt))
    )
    .where(
      and(
        eq(schema.occurrence.sessionGroupId, sessionGroupId),
        isNull(schema.occurrence.deletedAt)
      )
    )
    .orderBy(asc(schema.occurrence.index));

  // Assembler par occurrence
  const occMap = new Map<string, CartOccurrence>();
  for (const r of rows) {
    if (!occMap.has(r.occurrenceId)) {
      occMap.set(r.occurrenceId, {
        occurrenceId: r.occurrenceId,
        index: r.occurrenceIndex,
        statut: r.occurrenceStatut,
        startAt: r.occurrenceStartAt ?? null,
        endAt: r.occurrenceEndAt ?? null,
        ticketSlots: [],
      });
    }
    occMap.get(r.occurrenceId)!.ticketSlots.push({
      ticketSlotId: r.ticketSlotId,
      providerRole: r.providerRole,
      statut: r.slotStatut,
      providerId: r.slotProviderId ?? null,
    });
  }

  const occurrences = Array.from(occMap.values());

  // Rôles requis = providerRoles distincts non-skipped sur l'occurrence cible
  // Si occurrenceId fourni → cibler cette occurrence, sinon première sans date
  const targetOccurrence = occurrenceId
    ? (occurrences.find((o) => o.occurrenceId === occurrenceId) ?? occurrences.find((o) => !o.startAt) ?? occurrences[0])
    : (occurrences.find((o) => !o.startAt) ?? occurrences[0]);
  const firstUnscheduled = targetOccurrence;
  const requiredRoles = firstUnscheduled
    ? [...new Set(
        firstUnscheduled.ticketSlots
          .filter((s) => s.statut !== "skipped" && s.statut !== "cancelled")
          .map((s) => s.providerRole)
      )]
    : [];

  return { id: sg.id, nom: sg.nom, durationMin: sg.durationMin, occurrences, requiredRoles };
}
