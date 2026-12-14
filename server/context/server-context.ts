/**
 * Server Context - centralized session and authorization.
 *
 * Provides:
 * - getServerContext(): returns { userId, centreId, role } from session
 * - requireRole(): redirects if role not in allowed list
 *
 * Centre isolation: every query filters explicitly on ctx.centreId (never a
 * client value). The former generic applyCenterScope() helper was unused and
 * silently dropped the centre filter on tables without deleted_at: removed.
 */

import { headers } from "next/headers";
import { auth } from "@/server/auth/config";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { CURRENT_CGU_VERSION, ROLES_REQUIRING_CGU } from "@/server/constants/legal";

export type AppRole = "super_admin" | "project_admin" | "referent" | "provider";

export interface ServerContext {
  userId: string;
  centreId: string | null;
  role: AppRole;
}

/**
 * Get current server context from session.
 */
export async function getServerContext(): Promise<ServerContext | null> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return null;
  }

  const user = session.user as unknown as {
    id: string;
    centreId: string | null;
    role: AppRole;
  };

  return {
    userId: user.id,
    centreId: user.centreId,
    role: user.role,
  };
}

/**
 * Require authenticated user, redirect to login if not authenticated.
 */
export async function requireAuth(): Promise<ServerContext> {
  const ctx = await getServerContext();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

/**
 * Require specific role(s), redirect if not authorized.
 * Redirects to /accept-cgu if the role must accept the current CGU version
 * and hasn't yet (skipped when the caller IS the /accept-cgu page itself).
 */
export async function requireRole(...allowed: AppRole[]): Promise<ServerContext> {
  const ctx = await requireAuth();
  if (!allowed.includes(ctx.role)) {
    redirect("/");
  }

  if ((ROLES_REQUIRING_CGU as readonly AppRole[]).includes(ctx.role)) {
    const [row] = await db
      .select({ cguVersion: schema.user.cguVersion })
      .from(schema.user)
      .where(eq(schema.user.id, ctx.userId));

    if (row?.cguVersion !== CURRENT_CGU_VERSION) {
      redirect("/accept-cgu");
    }
  }

  return ctx;
}

/**
 * Get default redirect path for user's role.
 */
export function getRedirectForRole(role: AppRole): string {
  switch (role) {
    case "super_admin":
    case "project_admin":
      return "/admin";
    case "referent":
      return "/app";
    case "provider":
      return "/pro";
    default:
      return "/";
  }
}
