import { describe, expect, it } from "vitest";
import { UpdateProjectSchema } from "./project";

const base = {
  id: "0b8e7c6d-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
  nom: "Passerelle CAP",
  startDate: null,
  endDate: null,
};

describe("UpdateProjectSchema", () => {
  it("accepts a list of centre ids", () => {
    const out = UpdateProjectSchema.safeParse({
      ...base,
      centreIds: ["1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f"],
    });
    expect(out.success).toBe(true);
  });

  it("refuses an empty centre list", () => {
    expect(UpdateProjectSchema.safeParse({ ...base, centreIds: [] }).success).toBe(false);
  });

  it("refuses a centre id that is not a uuid", () => {
    expect(UpdateProjectSchema.safeParse({ ...base, centreIds: ["centre-1"] }).success).toBe(false);
  });
});
