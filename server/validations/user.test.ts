import { describe, expect, it } from "vitest";
import { ChangePasswordSchema, CreateUserSchema, SetupPasswordSchema, UpdateUserSchema } from "./user";

// Multi-tenant invariant: a referent belongs to exactly one centre,
// super_admin and provider belong to none.
const CENTRE_ID = "6f1c2b0e-8a4d-4c1e-9b7a-2f3d4e5a6b7c";
const USER_ID = "0b8e7c6d-5a4f-4e3d-8c2b-1a0f9e8d7c6b";

describe("CreateUserSchema", () => {
  const base = { email: "  Jane.Doe@Example.COM ", name: "Jane Doe" };

  it("normalises the email (trim + lowercase)", () => {
    const out = CreateUserSchema.parse({ ...base, role: "provider" });
    expect(out.email).toBe("jane.doe@example.com");
  });

  it("requires a centre for a referent", () => {
    expect(CreateUserSchema.safeParse({ ...base, role: "referent" }).success).toBe(false);
    expect(CreateUserSchema.safeParse({ ...base, role: "referent", centreId: CENTRE_ID }).success).toBe(true);
  });

  it("forbids a centre for super_admin and provider", () => {
    for (const role of ["super_admin", "provider"] as const) {
      expect(CreateUserSchema.safeParse({ ...base, role, centreId: CENTRE_ID }).success).toBe(false);
      expect(CreateUserSchema.safeParse({ ...base, role }).success).toBe(true);
    }
  });

  it("rejects unknown roles and malformed ids", () => {
    expect(CreateUserSchema.safeParse({ ...base, role: "owner" }).success).toBe(false);
    expect(CreateUserSchema.safeParse({ ...base, role: "referent", centreId: "1" }).success).toBe(false);
  });
});

describe("UpdateUserSchema", () => {
  it("applies the same centre rules as creation", () => {
    const base = { id: USER_ID, email: "a@b.fr" };
    expect(UpdateUserSchema.safeParse({ ...base, role: "referent" }).success).toBe(false);
    expect(UpdateUserSchema.safeParse({ ...base, role: "provider", centreId: CENTRE_ID }).success).toBe(false);
    expect(UpdateUserSchema.safeParse({ ...base, role: "referent", centreId: CENTRE_ID }).success).toBe(true);
  });
});

describe("password schemas", () => {
  it("requires 8+ characters and CGU acceptance on account setup", () => {
    expect(SetupPasswordSchema.safeParse({ token: "t", password: "short", cguAccepted: true }).success).toBe(false);
    expect(SetupPasswordSchema.safeParse({ token: "t", password: "long-enough", cguAccepted: false }).success).toBe(false);
    expect(SetupPasswordSchema.safeParse({ token: "t", password: "long-enough", cguAccepted: true }).success).toBe(true);
  });

  it("requires the confirmation to match", () => {
    const base = { currentPassword: "old", newPassword: "new-password" };
    expect(ChangePasswordSchema.safeParse({ ...base, confirmPassword: "other" }).success).toBe(false);
    expect(ChangePasswordSchema.safeParse({ ...base, confirmPassword: "new-password" }).success).toBe(true);
  });
});
