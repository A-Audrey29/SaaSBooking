import { describe, expect, it } from "vitest";
import {
  ConfirmDirectoryRequestSchema,
  CreateDirectoryRequestSchema,
} from "./directory-booking";

const ID = "0b8e7c6d-5a4f-4e3d-8c2b-1a0f9e8d7c6b";

describe("CreateDirectoryRequestSchema", () => {
  it("accepts a need and trims it", () => {
    const out = CreateDirectoryRequestSchema.safeParse({
      providerId: ID,
      besoin: "  Atelier parentalité pour 8 parents  ",
      preferredDate: "2027-02-10",
    });
    expect(out.success).toBe(true);
    if (out.success) expect(out.data.besoin).toBe("Atelier parentalité pour 8 parents");
  });

  it("refuses a too short need, even padded with spaces", () => {
    expect(
      CreateDirectoryRequestSchema.safeParse({ providerId: ID, besoin: "   court   ", preferredDate: "2027-02-10" })
        .success
    ).toBe(false);
  });

  it("refuses an invalid date", () => {
    expect(
      CreateDirectoryRequestSchema.safeParse({
        providerId: ID,
        besoin: "Un besoin assez long",
        preferredDate: "10/02/2027",
      }).success
    ).toBe(false);
  });
});

describe("ConfirmDirectoryRequestSchema", () => {
  const base = { id: ID, date: "2027-02-10", startTime: "09:30", durationMin: "90" };

  it("accepts a time and coerces the duration from a form string", () => {
    const out = ConfirmDirectoryRequestSchema.safeParse(base);
    expect(out.success).toBe(true);
    if (out.success) expect(out.data.durationMin).toBe(90);
  });

  it("refuses an invalid time and out-of-range durations", () => {
    expect(ConfirmDirectoryRequestSchema.safeParse({ ...base, startTime: "25:00" }).success).toBe(false);
    expect(ConfirmDirectoryRequestSchema.safeParse({ ...base, durationMin: "5" }).success).toBe(false);
    expect(ConfirmDirectoryRequestSchema.safeParse({ ...base, durationMin: "800" }).success).toBe(false);
  });
});
