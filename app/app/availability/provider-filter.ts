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
