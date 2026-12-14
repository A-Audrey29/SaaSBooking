import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * Regression net: every exported server action must check the session
 * (requireRole / requireAuth / getServerContext), except the public flows
 * listed below. A new action without an auth check fails this test.
 *
 * Limit: static check. It proves the call is present, not that the right
 * role or centre scope is used — that stays a code review job.
 */
const ROOT = path.resolve(__dirname, "../..");
const SCAN_DIRS = ["app", "server"];
const AUTH_CALL = /\b(requireRole|requireAuth|getServerContext)\s*\(/;

// Public by design: the user is not logged in yet.
const PUBLIC_ACTIONS = new Set([
  "app/login/login.action.ts#login",
  "app/login/dev-login.action.ts#devLogin", // blocked outside NODE_ENV=development
  "app/forgot-password/forgot-password.action.ts#requestPasswordReset",
  "app/reset-password/reset-password.action.ts#resetPassword",
  "app/admin/users/users.actions.ts#setupPassword", // invitation link: single-use, expiring token
]);

function listTsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return listTsFiles(full);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [full] : [];
  });
}

/** Split a file into exported functions; each body runs until the next export. */
function exportedFunctions(source: string): { name: string; body: string }[] {
  const re = /^export\s+(?:async\s+)?function\s+(\w+)/gm;
  const marks = [...source.matchAll(re)];
  return marks.map((m, i) => ({
    name: m[1],
    body: source.slice(m.index, marks[i + 1]?.index ?? source.length),
  }));
}

const serverActionFiles = SCAN_DIRS.flatMap((d) => listTsFiles(path.join(ROOT, d))).filter((f) =>
  /^\s*["']use server["']/.test(readFileSync(f, "utf8"))
);

describe("server actions", () => {
  it("finds the server action files", () => {
    expect(serverActionFiles.length).toBeGreaterThan(10);
  });

  it("every exported action checks the session unless explicitly public", () => {
    const missing: string[] = [];
    for (const file of serverActionFiles) {
      const rel = path.relative(ROOT, file).split(path.sep).join("/");
      for (const fn of exportedFunctions(readFileSync(file, "utf8"))) {
        const key = `${rel}#${fn.name}`;
        if (!PUBLIC_ACTIONS.has(key) && !AUTH_CALL.test(fn.body)) missing.push(key);
      }
    }
    expect(missing).toEqual([]);
  });

  it("the dev login refuses to run outside development", () => {
    const src = readFileSync(path.join(ROOT, "app/login/dev-login.action.ts"), "utf8");
    expect(src).toMatch(/process\.env\.NODE_ENV !== "development"\) throw/);
  });
});
