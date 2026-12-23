import { describe, expect, it } from "vitest";
import { filterNavForCentre } from "./cap-nav";

const items = [
  { href: "/app" },
  { href: "/app/availability" },
  { href: "/app/providers" },
  { href: "/app/sessions/new" },
  { href: "/app/contact" },
  { href: "/app/aide" },
];

describe("filterNavForCentre", () => {
  it("keeps every entry for a CAP centre (nothing changes for them)", () => {
    expect(filterNavForCentre(items, true)).toEqual(items);
  });

  it("hides the CAP entries but keeps the directory, contact and FAQ for other centres", () => {
    expect(filterNavForCentre(items, false).map((i) => i.href)).toEqual([
      "/app/providers",
      "/app/contact",
      "/app/aide",
    ]);
  });
});
