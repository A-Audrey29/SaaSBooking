/** Menu entries that only make sense for a centre attached to a Passerelle CAP project. */
export const CAP_ONLY_HREFS: readonly string[] = ["/app", "/app/availability", "/app/sessions/new"];

/** Hides the CAP entries for a centre without CAP project (the directory stays open to everyone). */
export function filterNavForCentre<T extends { href: string }>(items: readonly T[], hasCap: boolean): T[] {
  return hasCap ? [...items] : items.filter((i) => !CAP_ONLY_HREFS.includes(i.href));
}
