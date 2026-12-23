import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/server/db/client";

/** True when the centre is attached (project_centre) to a project that is not deleted. */
export async function isCentreInCapProject(centreId: string): Promise<boolean> {
  const [row] = await db
    .select({ projectId: schema.projectCentre.projectId })
    .from(schema.projectCentre)
    .innerJoin(schema.project, eq(schema.projectCentre.projectId, schema.project.id))
    .where(and(eq(schema.projectCentre.centreId, centreId), isNull(schema.project.deletedAt)))
    .limit(1);
  return !!row;
}

/** Guard for CAP pages: a centre without CAP project is sent to the directory. */
export async function requireCapCentre(centreId: string): Promise<void> {
  if (!(await isCentreInCapProject(centreId))) redirect("/app/providers");
}
