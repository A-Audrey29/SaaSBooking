import "server-only";

import { and, desc, eq, gt, inArray, isNotNull, isNull, lt } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import type { Interval } from "@/server/lib/interval";

type Db = typeof db;
// Works with the root client and inside db.transaction(tx => ...)
type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Requests sent by one centre (referent "Mes demandes"). Scoped by centreId from ServerContext. */
export async function listDirectoryRequestsForCentre(centreId: string) {
  return db
    .select({
      id: schema.directoryBooking.id,
      providerNom: schema.provider.nom,
      metierNom: schema.metier.nom,
      besoin: schema.directoryBooking.besoin,
      lieu: schema.directoryBooking.lieu,
      preferredDate: schema.directoryBooking.preferredDate,
      startAt: schema.directoryBooking.startAt,
      endAt: schema.directoryBooking.endAt,
      statut: schema.directoryBooking.statut,
      createdAt: schema.directoryBooking.createdAt,
      timezone: schema.centre.timezone,
    })
    .from(schema.directoryBooking)
    .innerJoin(schema.provider, eq(schema.directoryBooking.providerId, schema.provider.id))
    .leftJoin(schema.metier, eq(schema.provider.metierId, schema.metier.id))
    .innerJoin(schema.centre, eq(schema.directoryBooking.centreId, schema.centre.id))
    .where(and(eq(schema.directoryBooking.centreId, centreId), isNull(schema.directoryBooking.deletedAt)))
    .orderBy(desc(schema.directoryBooking.createdAt))
    .limit(50);
}
export type CentreDirectoryRequest = Awaited<ReturnType<typeof listDirectoryRequestsForCentre>>[number];

/** Requests received by one provider (/pro/missions). Scoped by providerId from the session user. */
export async function listDirectoryRequestsForProvider(providerId: string) {
  return db
    .select({
      id: schema.directoryBooking.id,
      centreNom: schema.centre.nom,
      centreTelephone: schema.centre.telephone,
      timezone: schema.centre.timezone,
      requesterName: schema.user.name,
      requesterEmail: schema.user.email,
      besoin: schema.directoryBooking.besoin,
      lieu: schema.directoryBooking.lieu,
      preferredDate: schema.directoryBooking.preferredDate,
      startAt: schema.directoryBooking.startAt,
      endAt: schema.directoryBooking.endAt,
      statut: schema.directoryBooking.statut,
      createdAt: schema.directoryBooking.createdAt,
    })
    .from(schema.directoryBooking)
    .innerJoin(schema.centre, eq(schema.directoryBooking.centreId, schema.centre.id))
    .leftJoin(schema.user, eq(schema.directoryBooking.requestedBy, schema.user.id))
    .where(and(eq(schema.directoryBooking.providerId, providerId), isNull(schema.directoryBooking.deletedAt)))
    .orderBy(desc(schema.directoryBooking.createdAt))
    .limit(50);
}
export type ProviderDirectoryRequest = Awaited<ReturnType<typeof listDirectoryRequestsForProvider>>[number];

/**
 * Time ranges where each provider is already engaged, in [from, to]:
 * - Passerelle CAP: ticket_slot pending or confirmed (dated occurrence)
 * - Directory: confirmed requests
 * Used by both flows so that one provider is never booked twice at the same time.
 */
export async function getProvidersBusyIntervals(
  providerIds: readonly string[],
  from: Date,
  to: Date,
  conn: DbOrTx = db
): Promise<Map<string, Interval[]>> {
  const byProvider = new Map<string, Interval[]>();
  if (providerIds.length === 0) return byProvider;
  const ids = [...providerIds];

  const cap = await conn
    .select({
      providerId: schema.ticketSlot.providerId,
      startAt: schema.occurrence.startAt,
      endAt: schema.occurrence.endAt,
    })
    .from(schema.ticketSlot)
    .innerJoin(schema.ticket, eq(schema.ticketSlot.ticketId, schema.ticket.id))
    .innerJoin(schema.occurrence, eq(schema.ticket.occurrenceId, schema.occurrence.id))
    .where(
      and(
        inArray(schema.ticketSlot.providerId, ids),
        inArray(schema.ticketSlot.statut, ["pending", "confirmed"]),
        isNull(schema.ticketSlot.deletedAt),
        isNull(schema.ticket.deletedAt),
        isNull(schema.occurrence.deletedAt),
        isNotNull(schema.occurrence.startAt),
        isNotNull(schema.occurrence.endAt),
        lt(schema.occurrence.startAt, to),
        gt(schema.occurrence.endAt, from)
      )
    );

  const directory = await conn
    .select({
      providerId: schema.directoryBooking.providerId,
      startAt: schema.directoryBooking.startAt,
      endAt: schema.directoryBooking.endAt,
    })
    .from(schema.directoryBooking)
    .where(
      and(
        inArray(schema.directoryBooking.providerId, ids),
        eq(schema.directoryBooking.statut, "confirmed"),
        isNull(schema.directoryBooking.deletedAt),
        lt(schema.directoryBooking.startAt, to),
        gt(schema.directoryBooking.endAt, from)
      )
    );

  for (const r of [...cap, ...directory]) {
    if (!r.providerId || !r.startAt || !r.endAt) continue;
    const list = byProvider.get(r.providerId) ?? [];
    list.push({ startAt: r.startAt, endAt: r.endAt });
    byProvider.set(r.providerId, list);
  }
  return byProvider;
}

/** Same as getProvidersBusyIntervals, for a single provider. */
export async function getProviderBusyIntervals(
  providerId: string,
  from: Date,
  to: Date,
  conn: DbOrTx = db
): Promise<Interval[]> {
  const byProvider = await getProvidersBusyIntervals([providerId], from, to, conn);
  return byProvider.get(providerId) ?? [];
}
