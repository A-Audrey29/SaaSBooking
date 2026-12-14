import { describe, expect, it } from "vitest";
import { UpdateProviderSchema } from "./provider";

describe("UpdateProviderSchema", () => {
  it("accepts an email pasted with surrounding spaces and trims it", () => {
    const out = UpdateProviderSchema.safeParse({
      id: "0b8e7c6d-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
      nom: "Atelier Test",
      email: "  contact@atelier.fr ",
      telephone: "",
      ville: "",
    });
    expect(out.success).toBe(true);
    if (out.success) expect(out.data.email).toBe("contact@atelier.fr");
  });
});
