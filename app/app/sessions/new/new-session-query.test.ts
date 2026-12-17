import { describe, expect, it } from "vitest";
import { buildNewSessionQuery, parseNewSessionDraft, type NewSessionDraft } from "./new-session-query";

const draft: NewSessionDraft = {
  workshopId: "w1",
  workshopRoleGroupId: "g1",
  checkedSlotIds: ["s1", "s2"],
  nom: "Groupe parents & ados",
  sessionNumber: 2,
  seanceNumber: 1,
  notes: "Salle B, 1er étage",
  metierNoms: ["Psychologue", "Éducateur"],
};

const toParams = (query: string) => Object.fromEntries(new URLSearchParams(query));

describe("new session draft in the URL", () => {
  it("survives a round trip, accents and special characters included", () => {
    expect(parseNewSessionDraft(toParams(buildNewSessionQuery(draft)))).toEqual(draft);
  });

  it("returns null without workshop or role group", () => {
    expect(parseNewSessionDraft({ nom: "x" })).toBeNull();
  });

  it("falls back to 1 for missing or invalid numbers", () => {
    const d = parseNewSessionDraft({ workshopId: "w", workshopRoleGroupId: "g", sessionNumber: "abc" });
    expect(d?.sessionNumber).toBe(1);
    expect(d?.seanceNumber).toBe(1);
    expect(d?.checkedSlotIds).toEqual([]);
  });
});
