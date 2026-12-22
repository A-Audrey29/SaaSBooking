/** Calendar filters: métiers (none selected = all) and city ("" = all cities). */
export const ALL_VILLES = "";

export function isProviderShown(
  p: { metierNom: string; ville: string | null },
  metiers: ReadonlySet<string>,
  ville: string
): boolean {
  if (metiers.size > 0 && !metiers.has(p.metierNom)) return false;
  if (ville !== ALL_VILLES && p.ville !== ville) return false;
  return true;
}

/** Distinct cities, sorted in French order, without empty values. */
export function listVilles(providers: readonly { ville: string | null }[]): string[] {
  return [...new Set(providers.map((p) => p.ville?.trim()).filter((v): v is string => !!v))].sort(
    (a, b) => a.localeCompare(b, "fr")
  );
}

/**
 * Métiers a centre may book for Passerelle CAP: those required by its workshops (set by the FEVES
 * admin), plus those of the session being organised (kept even if a workshop changed since).
 * Directory-only métiers (plumber, electrician…) are therefore never offered in this calendar.
 */
export function capMetierNoms(
  workshopMetiers: readonly string[],
  sessionMetiers: readonly string[]
): string[] {
  return [...new Set([...workshopMetiers, ...sessionMetiers].map((m) => m.trim()).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "fr")
  );
}

/**
 * First requested slot whose provider does not practise the requested métier (or is unknown), or null.
 * Server-side guard: the calendar only offers matching providers, but its request can be forged.
 */
export function findMetierMismatch<T extends { providerId: string; role: string }>(
  slots: readonly T[],
  metierByProvider: ReadonlyMap<string, string>
): T | null {
  return slots.find((s) => metierByProvider.get(s.providerId) !== s.role) ?? null;
}
