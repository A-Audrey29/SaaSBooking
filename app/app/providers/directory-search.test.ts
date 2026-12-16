import { describe, expect, it } from "vitest";
import { ALL_METIERS, matchesDirectorySearch, type SearchableProvider } from "./directory-search";

const psy: SearchableProvider = {
  nom: "Marie Dupont",
  ville: "Les Abymes",
  metierId: "m-psy",
  metierNom: "Psychologue",
  bio: "Ateliers de parentalité",
};

describe("matchesDirectorySearch", () => {
  it("matches everything with an empty keyword and all métiers", () => {
    expect(matchesDirectorySearch(psy, "  ", ALL_METIERS)).toBe(true);
  });

  it("filters on the exact métier", () => {
    expect(matchesDirectorySearch(psy, "", "m-psy")).toBe(true);
    expect(matchesDirectorySearch(psy, "", "m-other")).toBe(false);
  });

  it("finds a keyword in name, city, métier or bio, case-insensitive", () => {
    expect(matchesDirectorySearch(psy, "dupont", ALL_METIERS)).toBe(true);
    expect(matchesDirectorySearch(psy, "abymes", ALL_METIERS)).toBe(true);
    expect(matchesDirectorySearch(psy, "PSYCHO", ALL_METIERS)).toBe(true);
    expect(matchesDirectorySearch(psy, "parentalité", ALL_METIERS)).toBe(true);
    expect(matchesDirectorySearch(psy, "plombier", ALL_METIERS)).toBe(false);
  });

  it("does not crash on missing city or bio", () => {
    const bare = { ...psy, ville: null, bio: null };
    expect(matchesDirectorySearch(bare, "abymes", ALL_METIERS)).toBe(false);
  });
});
