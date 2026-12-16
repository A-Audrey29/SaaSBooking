"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { requireRole } from "@/server/context/server-context";
import { getProviderByUserId } from "@/server/queries/provider";
import { getProviderBusyIntervals } from "@/server/queries/directory-booking";
import { logAudit } from "@/server/queries/audit";
import { findConflict, TRAVEL_BUFFER_MS } from "@/server/lib/interval";
import { zonedLocalToUtc } from "@/server/lib/zoned-time";
import {
  ConfirmDirectoryRequestSchema,
  DirectoryRequestIdSchema,
  type ConfirmDirectoryRequestInput,
} from "@/server/validations/directory-booking";
import { sendDirectoryResponseEmail } from "@/server/emails/send-directory-response";

type ActionResult = { ok: true } | { ok: false; error: string };

/** Thrown inside the transaction for expected refusals (shown as is to the provider). */
class RefusalError extends Error {}

/**
 * Provider confirms a directory request and fixes its time.
 * The time slot must be free: no CAP intervention (pending/confirmed) and no
 * other confirmed directory request, 30 min travel time included.
 */
export async function confirmDirectoryRequest(input: ConfirmDirectoryRequestInput): Promise<ActionResult> {
  try {
    const ctx = await requireRole("provider");
    const validated = ConfirmDirectoryRequestSchema.parse(input);
    const provider = await getProviderByUserId(ctx.userId);
    if (!provider) return { ok: false, error: "Prestataire introuvable" };

    const result = await db.transaction(async (tx) => {
      // Lock the provider row: two confirmations of the same provider run one after the other,
      // so they cannot both take the same time slot.
      await tx
        .select({ id: schema.provider.id })
        .from(schema.provider)
        .where(eq(schema.provider.id, provider.id))
        .for("update");

      const [booking] = await tx
        .select({
          id: schema.directoryBooking.id,
          statut: schema.directoryBooking.statut,
          timezone: schema.centre.timezone,
          requesterEmail: schema.user.email,
        })
        .from(schema.directoryBooking)
        .innerJoin(schema.centre, eq(schema.directoryBooking.centreId, schema.centre.id))
        .leftJoin(schema.user, eq(schema.directoryBooking.requestedBy, schema.user.id))
        .where(
          and(
            eq(schema.directoryBooking.id, validated.id),
            eq(schema.directoryBooking.providerId, provider.id), // only my own requests
            isNull(schema.directoryBooking.deletedAt)
          )
        );
      if (!booking) throw new RefusalError("Demande introuvable");
      if (booking.statut !== "pending") throw new RefusalError("Cette demande n'est plus en attente");

      const startAt = zonedLocalToUtc(validated.date, validated.startTime, booking.timezone);
      const endAt = new Date(startAt.getTime() + validated.durationMin * 60_000);
      if (startAt.getTime() <= Date.now()) throw new RefusalError("Choisissez un horaire à venir");

      const busy = await getProviderBusyIntervals(
        provider.id,
        new Date(startAt.getTime() - TRAVEL_BUFFER_MS),
        new Date(endAt.getTime() + TRAVEL_BUFFER_MS),
        tx
      );
      if (findConflict({ startAt, endAt }, busy)) {
        throw new RefusalError(
          "Vous avez déjà une intervention sur ce créneau (30 min de trajet comprises). Choisissez un autre horaire."
        );
      }

      const now = new Date();
      await tx
        .update(schema.directoryBooking)
        .set({ statut: "confirmed", startAt, endAt, respondedAt: now, updatedAt: now })
        .where(eq(schema.directoryBooking.id, booking.id));

      return { startAt, endAt, timezone: booking.timezone, requesterEmail: booking.requesterEmail };
    });

    await logAudit(ctx, "update", "directory_booking", validated.id, { statut: "pending" }, {
      statut: "confirmed",
      startAt: result.startAt.toISOString(),
      endAt: result.endAt.toISOString(),
    });

    if (result.requesterEmail) {
      await sendDirectoryResponseEmail({
        to: result.requesterEmail,
        providerName: provider.nom,
        decision: "confirmed",
        startAt: result.startAt,
        endAt: result.endAt,
        timeZone: result.timezone,
      });
    }

    revalidatePath("/pro/missions");
    return { ok: true };
  } catch (error) {
    if (error instanceof RefusalError) return { ok: false, error: error.message };
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}

/** Provider refuses a pending directory request. */
export async function refuseDirectoryRequest(input: { id: string }): Promise<ActionResult> {
  try {
    const ctx = await requireRole("provider");
    const { id } = DirectoryRequestIdSchema.parse(input);
    const provider = await getProviderByUserId(ctx.userId);
    if (!provider) return { ok: false, error: "Prestataire introuvable" };

    const now = new Date();
    const [updated] = await db
      .update(schema.directoryBooking)
      .set({ statut: "refused", respondedAt: now, updatedAt: now })
      .where(
        and(
          eq(schema.directoryBooking.id, id),
          eq(schema.directoryBooking.providerId, provider.id), // only my own requests
          eq(schema.directoryBooking.statut, "pending"),
          isNull(schema.directoryBooking.deletedAt)
        )
      )
      .returning({ requestedBy: schema.directoryBooking.requestedBy });
    if (!updated) return { ok: false, error: "Demande introuvable ou plus en attente" };

    await logAudit(ctx, "update", "directory_booking", id, { statut: "pending" }, { statut: "refused" });

    if (updated.requestedBy) {
      const [requester] = await db
        .select({ email: schema.user.email })
        .from(schema.user)
        .where(eq(schema.user.id, updated.requestedBy));
      if (requester) {
        await sendDirectoryResponseEmail({ to: requester.email, providerName: provider.nom, decision: "refused" });
      }
    }

    revalidatePath("/pro/missions");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}
