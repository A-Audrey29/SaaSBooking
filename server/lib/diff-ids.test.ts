import { describe, expect, it } from "vitest";
import { diffIds } from "./diff-ids";

describe("diffIds", () => {
  it("returns ids to add and ids to remove", () => {
    expect(diffIds(["a", "b"], ["b", "c"])).toEqual({ toAdd: ["c"], toRemove: ["a"] });
  });

  it("returns nothing when lists are identical, whatever the order", () => {
    expect(diffIds(["a", "b"], ["b", "a"])).toEqual({ toAdd: [], toRemove: [] });
  });

  it("ignores duplicates in the wanted list", () => {
    expect(diffIds([], ["a", "a"])).toEqual({ toAdd: ["a"], toRemove: [] });
  });
});
