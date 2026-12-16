/**
 * Directory filter: métier (exact) + free keyword on name, city, métier and bio.
 * Keyword is case-insensitive and trimmed; an empty keyword matches everything.
 */
export interface SearchableProvider {
  nom: string;
  ville: string | null;
  metierId: string | null;
  metierNom: string | null;
  bio: string | null;
}

export const ALL_METIERS = "all";

export function matchesDirectorySearch(
  provider: SearchableProvider,
  keyword: string,
  metierFilter: string
): boolean {
  if (metierFilter !== ALL_METIERS && provider.metierId !== metierFilter) return false;

  const query = keyword.trim().toLowerCase();
  if (!query) return true;

  const haystack = [provider.nom, provider.ville, provider.metierNom, provider.bio]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}
