import { describe, expect, it } from "vitest";
import { findBusyBooking, findConflict, overlapsWithBuffer, widen } from "./interval";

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

describe("widen", () => {
  it("adds 30 min of travel time on both sides", () => {
    expect(widen(slot("10:00", "11:00"))).toEqual(slot("09:30", "11:30"));
  });
});

describe("findBusyBooking", () => {
  const busy = new Map([["p1", [slot("10:00", "11:00")]]]);

  it("returns null when every provider is free", () => {
    expect(findBusyBooking([{ providerId: "p1", ...slot("14:00", "15:00") }], busy)).toBeNull();
  });

  it("returns the booking whose provider is already taken", () => {
    const taken = { providerId: "p1", ...slot("10:30", "11:30") };
    expect(findBusyBooking([{ providerId: "p2", ...slot("10:30", "11:30") }, taken], busy)).toBe(taken);
  });

  it("only checks each provider against their own engagements", () => {
    expect(findBusyBooking([{ providerId: "p2", ...slot("10:00", "11:00") }], busy)).toBeNull();
  });
});
