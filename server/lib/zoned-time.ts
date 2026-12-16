/**
 * Converts a local wall-clock time in a given IANA time zone to a UTC Date.
 * No dependency: uses Intl. Handles DST (e.g. Europe/Paris) as well as
 * fixed-offset zones (America/Guadeloupe, UTC-4).
 *
 * @param date "YYYY-MM-DD"  @param time "HH:MM"  @param timeZone e.g. centre.timezone
 */
export function zonedLocalToUtc(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const asIfUtc = Date.UTC(y, mo - 1, d, h, mi);
  // First guess, then correct once with the offset at the guessed instant (DST edges).
  const firstGuess = asIfUtc - tzOffsetMs(new Date(asIfUtc), timeZone);
  return new Date(asIfUtc - tzOffsetMs(new Date(firstGuess), timeZone));
}

/** Offset of `timeZone` from UTC at instant `at`, in ms (Guadeloupe → -4h). */
function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return localAsUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Today's local date ("YYYY-MM-DD") in `timeZone`, at instant `now`. */
export function localDateInZone(timeZone: string, now: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** "2027-02-10" → "mercredi 10 février 2027" (calendar date, no time zone shift). */
export function formatLocalDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "mercredi 10 février 2027, 09:30 – 11:00" in the centre's time zone. */
export function formatBookingRange(startAt: Date, endAt: Date, timeZone: string): string {
  const day = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(startAt);
  const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone });
  return `${day}, ${time.format(startAt)} – ${time.format(endAt)}`;
}
