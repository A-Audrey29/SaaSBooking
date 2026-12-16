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
