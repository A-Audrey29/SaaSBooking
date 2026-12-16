/**
 * Directory booking - a member centre asks a provider for an intervention
 * from the directory (outside Passerelle CAP workshops). BDR-029.
 *
 * Flow: referent sends a need + preferred date (pending) → the provider fixes
 * start/end and confirms, or refuses. The referent may cancel.
 * Isolation: centre side by `centre_id` (from ServerContext), provider side
 * by `provider_id` (from the provider linked to the session user).
 */

import { pgTable, uuid, timestamp, text, date, index, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { provider } from "./provider";
import { centre } from "./centre";
import { user } from "./auth";

export const DIRECTORY_BOOKING_STATUTS = ["pending", "confirmed", "refused", "cancelled"] as const;
export type DirectoryBookingStatut = (typeof DIRECTORY_BOOKING_STATUTS)[number];

export const directoryBooking = pgTable(
  "directory_booking",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => provider.id, { onDelete: "restrict" }),
    centreId: uuid("centre_id")
      .notNull()
      .references(() => centre.id, { onDelete: "restrict" }),
    requestedBy: uuid("requested_by").references(() => user.id, { onDelete: "set null" }),
    besoin: text("besoin").notNull(),
    lieu: text("lieu"),
    preferredDate: date("preferred_date").notNull(), // local date wished by the centre
    // Fixed by the provider when confirming (UTC)
    startAt: timestamp("start_at", { mode: "date", withTimezone: true }),
    endAt: timestamp("end_at", { mode: "date", withTimezone: true }),
    statut: text("statut").notNull().default("pending"),
    respondedAt: timestamp("responded_at", { mode: "date", withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }), // soft delete
  },
  (table) => ({
    providerIdx: index("directory_booking_provider_idx").on(table.providerId),
    centreIdx: index("directory_booking_centre_idx").on(table.centreId),
    statutIdx: index("directory_booking_statut_idx").on(table.statut),
    statutCheck: check(
      "directory_booking_statut_check",
      sql`${table.statut} IN ('pending', 'confirmed', 'refused', 'cancelled')`
    ),
    // A confirmed request always has a valid time range
    timesCheck: check(
      "directory_booking_times_check",
      sql`${table.statut} <> 'confirmed' OR (${table.startAt} IS NOT NULL AND ${table.endAt} IS NOT NULL AND ${table.endAt} > ${table.startAt})`
    ),
  })
);
