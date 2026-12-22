import { describe, expect, it } from "vitest";
import { ALL_VILLES, capMetierNoms, findMetierMismatch, isProviderShown, listVilles } from "./provider-filter";

const jean = { metierNom: "Éducateur", ville: "Le Gosier" };
const none = new Set<string>();

describe("isProviderShown", () => {
  it("shows everyone without filters", () => {
    expect(isProviderShown(jean, none, ALL_VILLES)).toBe(true);
  });

  it("filters on métier", () => {
    expect(isProviderShown(jean, new Set(["Éducateur"]), ALL_VILLES)).toBe(true);
    expect(isProviderShown(jean, new Set(["Psychologue"]), ALL_VILLES)).toBe(false);
  });

  it("filters on city, and hides providers without city when a city is chosen", () => {
    expect(isProviderShown(jean, none, "Le Gosier")).toBe(true);
    expect(isProviderShown(jean, none, "Baie-Mahault")).toBe(false);
    expect(isProviderShown({ metierNom: "Éducateur", ville: null }, none, "Le Gosier")).toBe(false);
  });

  it("combines both filters", () => {
    expect(isProviderShown(jean, new Set(["Éducateur"]), "Le Gosier")).toBe(true);
    expect(isProviderShown(jean, new Set(["Psychologue"]), "Le Gosier")).toBe(false);
  });
});

describe("listVilles", () => {
  it("dedupes, trims, drops empty values and sorts in French", () => {
    expect(
      listVilles([{ ville: "Les Abymes" }, { ville: " Le Gosier" }, { ville: null }, { ville: "" }, { ville: "Le Gosier" }, { ville: "Basse-Terre" }])
    ).toEqual(["Basse-Terre", "Le Gosier", "Les Abymes"]);
  });
});

describe("capMetierNoms", () => {
  it("merges workshop and session métiers without duplicates", () => {
    expect(capMetierNoms(["Éducateur", "Psychologue"], ["Éducateur", "Animateur"])).toEqual([
      "Animateur",
      "Éducateur",
      "Psychologue",
    ]);
  });

  it("is empty for a centre without workshops nor session (no provider offered)", () => {
    expect(capMetierNoms([], [])).toEqual([]);
  });

  it("ignores blank names", () => {
    expect(capMetierNoms([" ", "Éducateur "], [])).toEqual(["Éducateur"]);
  });
});

describe("findMetierMismatch", () => {
  const metiers = new Map([["p1", "Éducateur"]]);

  it("accepts a provider on their own métier", () => {
    expect(findMetierMismatch([{ providerId: "p1", role: "Éducateur" }], metiers)).toBeNull();
  });

  it("refuses a provider on another métier (e.g. a plumber on an educator role)", () => {
    const bad = { providerId: "p1", role: "Psychologue" };
    expect(findMetierMismatch([bad], metiers)).toBe(bad);
  });

  it("refuses an unknown or deleted provider", () => {
    const unknown = { providerId: "p9", role: "Éducateur" };
    expect(findMetierMismatch([unknown], metiers)).toBe(unknown);
  });
});
