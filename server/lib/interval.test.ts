import { describe, expect, it } from "vitest";
import { findConflict, overlapsWithBuffer } from "./interval";

const at = (hhmm: string) => new Date(`2027-01-15T${hhmm}:00.000Z`);
const slot = (from: string, to: string) => ({ startAt: at(from), endAt: at(to) });

describe("overlapsWithBuffer", () => {
  it("detects a direct overlap", () => {
    expect(overlapsWithBuffer(slot("10:00", "11:00"), slot("10:30", "11:30"))).toBe(true);
  });

  it("keeps 30 min of travel time between two interventions", () => {
    expect(overlapsWithBuffer(slot("11:15", "12:00"), slot("10:00", "11:00"))).toBe(true);
    expect(overlapsWithBuffer(slot("11:30", "12:00"), slot("10:00", "11:00"))).toBe(false);
  });
});

describe("findConflict", () => {
  it("returns null when the provider is free", () => {
    expect(findConflict(slot("14:00", "15:00"), [slot("09:00", "10:00")])).toBeNull();
  });

  it("returns the conflicting interval", () => {
    const busy = [slot("09:00", "10:00"), slot("14:00", "16:00")];
    expect(findConflict(slot("15:00", "15:30"), busy)).toEqual(busy[1]);
  });
});
