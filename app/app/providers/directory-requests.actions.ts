"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { requireRole } from "@/server/context/server-context";
import { logAudit } from "@/server/queries/audit";
import { localDateInZone } from "@/server/lib/zoned-time";
import {
  CreateDirectoryRequestSchema,
  DirectoryRequestIdSchema,
  type CreateDirectoryRequestInput,
} from "@/server/validations/directory-booking";
import {
  sendDirectoryCancellationEmail,
  sendDirectoryRequestEmail,
} from "@/server/emails/send-directory-request";

type ActionResult = { ok: true } | { ok: false; error: string };

/** Referent asks a provider from the directory for an intervention. */
export async function createDirectoryRequest(input: CreateDirectoryRequestInput): Promise<ActionResult> {
  try {
    const ctx = await requireRole("referent");
    if (!ctx.centreId) return { ok: false, error: "Compte sans centre associé" };
    const validated = CreateDirectoryRequestSchema.parse(input);

    // Only providers with an account can answer in the app (choice Audrey 2026-12-16).
    const [provider] = await db
      .select({ id: schema.provider.id, nom: schema.provider.nom, email: schema.provider.email })
      .from(schema.provider)
      .where(
        and(
          eq(schema.provider.id, validated.providerId),
          isNull(schema.provider.deletedAt),
          isNotNull(schema.provider.userId)
        )
      );
    if (!provider) return { ok: false, error: "Ce prestataire ne reçoit pas de demande en ligne" };

    const [centre] = await db
      .select({ nom: schema.centre.nom, timezone: schema.centre.timezone })
      .from(schema.centre)
      .where(eq(schema.centre.id, ctx.centreId));
    if (!centre) return { ok: false, error: "Centre introuvable" };

    if (validated.preferredDate < localDateInZone(centre.timezone)) {
      return { ok: false, error: "La date souhaitée est déjà passée" };
    }

    const [created] = await db
      .insert(schema.directoryBooking)
      .values({
        providerId: provider.id,
        centreId: ctx.centreId,
        requestedBy: ctx.userId,
        besoin: validated.besoin,
        lieu: validated.lieu || null,
        preferredDate: validated.preferredDate,
      })
      .returning({ id: schema.directoryBooking.id });

    await logAudit(ctx, "create", "directory_booking", created.id, null, {
      providerId: provider.id,
      preferredDate: validated.preferredDate,
      statut: "pending",
    });

    // Email failure must not cancel the request: it is visible in /pro/missions anyway.
    await sendDirectoryRequestEmail({
      to: provider.email,
      providerName: provider.nom,
      centreName: centre.nom,
      preferredDate: validated.preferredDate,
    });

    revalidatePath("/app/providers");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}

/** Referent cancels one of its centre's requests (pending or confirmed). */
export async function cancelDirectoryRequest(input: { id: string }): Promise<ActionResult> {
  try {
    const ctx = await requireRole("referent");
    if (!ctx.centreId) return { ok: false, error: "Compte sans centre associé" };
    const { id } = DirectoryRequestIdSchema.parse(input);

    const [updated] = await db
      .update(schema.directoryBooking)
      .set({ statut: "cancelled", updatedAt: new Date() })
      .where(
        and(
          eq(schema.directoryBooking.id, id),
          eq(schema.directoryBooking.centreId, ctx.centreId), // tenant fence
          inArray(schema.directoryBooking.statut, ["pending", "confirmed"]),
          isNull(schema.directoryBooking.deletedAt)
        )
      )
      .returning({
        providerId: schema.directoryBooking.providerId,
        preferredDate: schema.directoryBooking.preferredDate,
      });
    if (!updated) return { ok: false, error: "Demande introuvable ou déjà clôturée" };

    await logAudit(ctx, "update", "directory_booking", id, null, { statut: "cancelled" });

    const [info] = await db
      .select({ providerNom: schema.provider.nom, providerEmail: schema.provider.email, centreNom: schema.centre.nom })
      .from(schema.provider)
      .innerJoin(schema.centre, eq(schema.centre.id, ctx.centreId))
      .where(eq(schema.provider.id, updated.providerId));
    if (info) {
      await sendDirectoryCancellationEmail({
        to: info.providerEmail,
        providerName: info.providerNom,
        centreName: info.centreNom,
        preferredDate: updated.preferredDate,
      });
    }

    revalidatePath("/app/providers");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}
