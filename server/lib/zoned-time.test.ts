import { describe, expect, it } from "vitest";
import { formatBookingRange, formatLocalDate, localDateInZone, zonedLocalToUtc } from "./zoned-time";

describe("zonedLocalToUtc", () => {
  it("Guadeloupe is UTC-4 all year", () => {
    expect(zonedLocalToUtc("2027-01-15", "09:30", "America/Guadeloupe").toISOString()).toBe(
      "2027-01-15T13:30:00.000Z"
    );
    expect(zonedLocalToUtc("2027-07-15", "09:30", "America/Guadeloupe").toISOString()).toBe(
      "2027-07-15T13:30:00.000Z"
    );
  });

  it("Paris follows winter / summer time", () => {
    expect(zonedLocalToUtc("2027-01-15", "09:30", "Europe/Paris").toISOString()).toBe(
      "2027-01-15T08:30:00.000Z"
    );
    expect(zonedLocalToUtc("2027-07-15", "09:30", "Europe/Paris").toISOString()).toBe(
      "2027-07-15T07:30:00.000Z"
    );
  });

  it("late evening local time lands on the next UTC day", () => {
    expect(zonedLocalToUtc("2027-03-01", "22:00", "America/Guadeloupe").toISOString()).toBe(
      "2027-03-02T02:00:00.000Z"
    );
  });
});

describe("localDateInZone", () => {
  it("returns the Guadeloupe date, not the UTC one, late in the evening", () => {
    // 2027-03-02 01:00 UTC = 2027-03-01 21:00 in Guadeloupe
    expect(localDateInZone("America/Guadeloupe", new Date("2027-03-02T01:00:00Z"))).toBe("2027-03-01");
  });
});

describe("formatLocalDate", () => {
  it("formats a calendar date in French without shifting the day", () => {
    expect(formatLocalDate("2027-02-10")).toBe("mercredi 10 février 2027");
  });
});

describe("formatBookingRange", () => {
  it("shows the range in the centre's time zone", () => {
    const start = new Date("2027-02-10T13:30:00Z");
    const end = new Date("2027-02-10T15:00:00Z");
    expect(formatBookingRange(start, end, "America/Guadeloupe")).toBe("mercredi 10 février 2027, 09:30 – 11:00");
  });
});
