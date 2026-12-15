"use server";

import { revalidatePath } from "next/cache";
import { eq, isNull, and, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { requireRole } from "@/server/context/server-context";
import { logAudit } from "@/server/queries/audit";
import { diffIds } from "@/server/lib/diff-ids";
import {
  CreateProjectSchema,
  UpdateProjectSchema,
  SoftDeleteProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
  type SoftDeleteProjectInput,
} from "@/server/validations/project";

export async function createProject(
  input: CreateProjectInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const ctx = await requireRole("super_admin");
    const validated = CreateProjectSchema.parse(input);

    await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(schema.project)
        .values({
          nom: validated.nom,
          description: validated.description ?? null,
          financeur: validated.financeur ?? null,
          startDate: validated.startDate ?? null,
          endDate: validated.endDate ?? null,
        })
        .returning();

      await tx.insert(schema.projectCentre).values(
        validated.centreIds.map((centreId) => ({
          projectId: created.id,
          centreId,
        }))
      );

      await logAudit(ctx, "create", "project", created.id, null, {
        centreIds: validated.centreIds,
        nom: created.nom,
      });
    });

    revalidatePath("/admin/projects");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}

export async function updateProject(
  input: UpdateProjectInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const ctx = await requireRole("super_admin");
    const validated = UpdateProjectSchema.parse(input);

    await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.project)
        .where(and(eq(schema.project.id, validated.id), isNull(schema.project.deletedAt)));

      if (!before) {
        throw new Error("Projet introuvable ou supprimé");
      }

      const [after] = await tx
        .update(schema.project)
        .set({
          nom: validated.nom,
          description: validated.description ?? null,
          financeur: validated.financeur ?? null,
          startDate: validated.startDate ?? null,
          endDate: validated.endDate ?? null,
          updatedAt: new Date(),
        })
        .where(eq(schema.project.id, validated.id))
        .returning();

      // Centres rattachés : on ne touche qu'aux liens qui changent.
      const currentLinks = await tx
        .select({ centreId: schema.projectCentre.centreId })
        .from(schema.projectCentre)
        .where(eq(schema.projectCentre.projectId, validated.id));
      const beforeCentreIds = currentLinks.map((l) => l.centreId);
      const { toAdd, toRemove } = diffIds(beforeCentreIds, validated.centreIds);

      if (toAdd.length > 0) {
        // Refuse un centre inconnu ou supprimé (l'id vient du navigateur).
        const activeCentres = await tx
          .select({ id: schema.centre.id })
          .from(schema.centre)
          .where(and(inArray(schema.centre.id, toAdd), isNull(schema.centre.deletedAt)));
        if (activeCentres.length !== toAdd.length) {
          throw new Error("Centre introuvable ou supprimé");
        }
        await tx
          .insert(schema.projectCentre)
          .values(toAdd.map((centreId) => ({ projectId: validated.id, centreId })));
      }

      if (toRemove.length > 0) {
        // project_centre est une table de liaison sans deleted_at : le lien est supprimé,
        // la trace (avant/après) reste dans audit_log.
        await tx
          .delete(schema.projectCentre)
          .where(
            and(
              eq(schema.projectCentre.projectId, validated.id),
              inArray(schema.projectCentre.centreId, toRemove)
            )
          );
      }

      await logAudit(
        ctx,
        "update",
        "project",
        validated.id,
        { nom: before.nom, financeur: before.financeur, centreIds: beforeCentreIds },
        { nom: after.nom, financeur: after.financeur, centreIds: validated.centreIds }
      );
    });

    revalidatePath("/admin/projects");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}

export async function softDeleteProject(
  input: SoftDeleteProjectInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const ctx = await requireRole("super_admin");
    const validated = SoftDeleteProjectSchema.parse(input);

    await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(schema.project)
        .where(and(eq(schema.project.id, validated.id), isNull(schema.project.deletedAt)));

      if (!before) {
        throw new Error("Projet introuvable ou déjà supprimé");
      }

      const now = new Date();
      await tx
        .update(schema.project)
        .set({ deletedAt: now, updatedAt: now })
        .where(eq(schema.project.id, validated.id));

      await logAudit(ctx, "soft_delete", "project", validated.id, {
        nom: before.nom,
      }, null);
    });

    revalidatePath("/admin/projects");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Erreur inconnue" };
  }
}
