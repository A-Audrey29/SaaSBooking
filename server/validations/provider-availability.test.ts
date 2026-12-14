import { describe, expect, it } from "vitest";
import {
  CreateAvailabilitySchema,
  CreateDateExceptionSchema,
  CreateRecurringAvailabilitiesSchema,
} from "./provider-availability";

describe("CreateAvailabilitySchema", () => {
  it("rejects an end before or equal to the start", () => {
    const at = "2026-12-14T10:00:00Z";
    expect(CreateAvailabilitySchema.safeParse({ startAt: at, endAt: at }).success).toBe(false);
    expect(
      CreateAvailabilitySchema.safeParse({ startAt: "2026-12-14T10:00:00Z", endAt: "2026-12-14T09:00:00Z" }).success
    ).toBe(false);
  });

  it("defaults kind to available", () => {
    const out = CreateAvailabilitySchema.parse({ startAt: "2026-12-14T09:00:00Z", endAt: "2026-12-14T10:00:00Z" });
    expect(out.kind).toBe("available");
  });
});

describe("CreateDateExceptionSchema", () => {
  it("accepts a full-day exception (no hours)", () => {
    expect(CreateDateExceptionSchema.safeParse({ date: "2026-12-24", kind: "unavailable" }).success).toBe(true);
  });

  it("requires start and end hours together, end after start", () => {
    const base = { date: "2026-12-24", kind: "available" as const };
    expect(CreateDateExceptionSchema.safeParse({ ...base, startTime: "09:00" }).success).toBe(false);
    expect(CreateDateExceptionSchema.safeParse({ ...base, startTime: "12:00", endTime: "09:00" }).success).toBe(false);
    expect(CreateDateExceptionSchema.safeParse({ ...base, startTime: "09:00", endTime: "12:00" }).success).toBe(true);
  });

  it("rejects malformed dates and hours", () => {
    expect(CreateDateExceptionSchema.safeParse({ date: "24/12/2026", kind: "available" }).success).toBe(false);
    expect(
      CreateDateExceptionSchema.safeParse({ date: "2026-12-24", kind: "available", startTime: "24:00", endTime: "25:00" })
        .success
    ).toBe(false);
  });
});

describe("CreateRecurringAvailabilitiesSchema", () => {
  const week = Array.from({ length: 7 }, () => ({ enabled: false, ranges: [] }));

  it("requires exactly 7 weekdays", () => {
    expect(
      CreateRecurringAvailabilitiesSchema.safeParse({ weekdays: week.slice(0, 6), from: "2027-01-01", to: "2027-01-31" })
        .success
    ).toBe(false);
  });

  it("rejects a window that ends before it starts", () => {
    expect(
      CreateRecurringAvailabilitiesSchema.safeParse({ weekdays: week, from: "2027-02-01", to: "2027-01-01" }).success
    ).toBe(false);
  });

  it("rejects an inverted time range", () => {
    const bad = week.map((d, i) => (i === 0 ? { enabled: true, ranges: [{ start: "12:00", end: "08:00" }] } : d));
    expect(
      CreateRecurringAvailabilitiesSchema.safeParse({ weekdays: bad, from: "2027-01-01", to: "2027-01-31" }).success
    ).toBe(false);
  });
});
