import { describe, expect, it } from "vitest";
import { assertSafeToWipe, findNonSeedEmails } from "./seed-guard";

describe("seed guard", () => {
  const seedEmails = [
    "admin@saasbooking.dev",
    "referent1@cs-abymes.gp",
    "jean.dumont@provider.dev",
    "ml.cadet@example.gp",
  ];

  it("allows wiping an empty database", () => {
    expect(() => assertSafeToWipe([], undefined)).not.toThrow();
  });

  it("allows wiping a database that only holds seed accounts", () => {
    expect(findNonSeedEmails(seedEmails)).toEqual([]);
    expect(() => assertSafeToWipe(seedEmails, undefined)).not.toThrow();
  });

  it("refuses to wipe a database that holds a real account", () => {
    const emails = [...seedEmails, "someone@gmail.com"];
    expect(() => assertSafeToWipe(emails, undefined)).toThrow(/Seed refused/);
  });

  it("does not treat look-alike domains as seed accounts", () => {
    expect(findNonSeedEmails(["a@devteam.fr", "b@example.gp.fr"])).toHaveLength(2);
  });

  it("only bypasses with the exact opt-in value", () => {
    const emails = ["someone@gmail.com"];
    expect(() => assertSafeToWipe(emails, "true")).toThrow();
    expect(() => assertSafeToWipe(emails, "yes")).not.toThrow();
  });
});
