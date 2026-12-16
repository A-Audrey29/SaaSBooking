/**
 * Can a centre see / book a workshop?
 *
 * - Private workshop (workshopCentreId set): only its own centre.
 * - Global workshop (workshopCentreId null): only centres linked to the
 *   workshop's project in project_centre (e.g. the centres ticked for
 *   Passerelle CAP in the admin).
 * - Never when the workshop or its project is soft-deleted.
 */
export interface WorkshopAccessInput {
  workshopCentreId: string | null;
  workshopDeleted: boolean;
  projectDeleted: boolean;
  centreLinkedToProject: boolean;
}

export function canCentreUseWorkshop(w: WorkshopAccessInput, centreId: string): boolean {
  if (w.workshopDeleted || w.projectDeleted) return false;
  if (w.workshopCentreId !== null) return w.workshopCentreId === centreId;
  return w.centreLinkedToProject;
}
