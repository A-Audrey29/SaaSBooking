export interface Interval {
  startAt: Date;
  endAt: Date;
}

/** Travel time kept free before and after each intervention (same as CAP). */
export const TRAVEL_BUFFER_MS = 30 * 60 * 1000;

/** True when `a` overlaps `b` once `b` is widened by `bufferMs` on both sides. */
export function overlapsWithBuffer(a: Interval, b: Interval, bufferMs = TRAVEL_BUFFER_MS): boolean {
  return (
    a.startAt.getTime() < b.endAt.getTime() + bufferMs &&
    a.endAt.getTime() > b.startAt.getTime() - bufferMs
  );
}

/** First busy interval that conflicts with `candidate`, or null if free. */
export function findConflict(
  candidate: Interval,
  busy: readonly Interval[],
  bufferMs = TRAVEL_BUFFER_MS
): Interval | null {
  return busy.find((b) => overlapsWithBuffer(candidate, b, bufferMs)) ?? null;
}

/** `interval` widened by `bufferMs` on both sides (used to grey out travel time in the calendar). */
export function widen(interval: Interval, bufferMs = TRAVEL_BUFFER_MS): Interval {
  return {
    startAt: new Date(interval.startAt.getTime() - bufferMs),
    endAt: new Date(interval.endAt.getTime() + bufferMs),
  };
}

/**
 * First requested booking whose provider is already engaged at that time, or null.
 * `busyByProvider` maps providerId → intervals where that provider is taken.
 */
export function findBusyBooking<T extends Interval & { providerId: string }>(
  bookings: readonly T[],
  busyByProvider: ReadonlyMap<string, readonly Interval[]>,
  bufferMs = TRAVEL_BUFFER_MS
): T | null {
  return (
    bookings.find((b) => findConflict(b, busyByProvider.get(b.providerId) ?? [], bufferMs) !== null) ??
    null
  );
}
