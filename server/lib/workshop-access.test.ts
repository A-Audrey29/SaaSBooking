import { describe, expect, it } from "vitest";
import { canCentreUseWorkshop, type WorkshopAccessInput } from "./workshop-access";

const CENTRE = "centre-a";
const globalWorkshop: WorkshopAccessInput = {
  workshopCentreId: null,
  workshopDeleted: false,
  projectDeleted: false,
  centreLinkedToProject: true,
};

describe("canCentreUseWorkshop", () => {
  it("allows a global workshop to a centre linked to the project (CAP centre)", () => {
    expect(canCentreUseWorkshop(globalWorkshop, CENTRE)).toBe(true);
  });

  it("refuses a global workshop to a centre not linked to the project", () => {
    expect(canCentreUseWorkshop({ ...globalWorkshop, centreLinkedToProject: false }, CENTRE)).toBe(false);
  });

  it("allows a private workshop to its own centre, even without project link", () => {
    const w = { ...globalWorkshop, workshopCentreId: CENTRE, centreLinkedToProject: false };
    expect(canCentreUseWorkshop(w, CENTRE)).toBe(true);
  });

  it("refuses a private workshop of another centre", () => {
    expect(canCentreUseWorkshop({ ...globalWorkshop, workshopCentreId: "centre-b" }, CENTRE)).toBe(false);
  });

  it("refuses a deleted workshop or a workshop of a deleted project", () => {
    expect(canCentreUseWorkshop({ ...globalWorkshop, workshopDeleted: true }, CENTRE)).toBe(false);
    expect(canCentreUseWorkshop({ ...globalWorkshop, projectDeleted: true }, CENTRE)).toBe(false);
  });
});
