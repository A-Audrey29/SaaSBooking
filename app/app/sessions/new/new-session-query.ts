/**
 * The session being organised travels in the URL between "Nouvelle séance"
 * and "Disponibilités" (nothing is written in DB before the requests are sent).
 * One place to write and read it, so both screens stay in sync.
 */
export interface NewSessionDraft {
  workshopId: string;
  workshopRoleGroupId: string;
  checkedSlotIds: string[];
  nom: string;
  sessionNumber: number;
  seanceNumber: number;
  notes?: string;
  metierNoms: string[];
}

export function buildNewSessionQuery(d: NewSessionDraft): string {
  const p = new URLSearchParams();
  if (d.metierNoms.length > 0) p.set("metiers", d.metierNoms.join(","));
  p.set("workshopId", d.workshopId);
  p.set("workshopRoleGroupId", d.workshopRoleGroupId);
  p.set("checkedSlotIds", d.checkedSlotIds.join(","));
  p.set("nom", d.nom);
  p.set("sessionNumber", String(d.sessionNumber));
  p.set("seanceNumber", String(d.seanceNumber));
  if (d.notes) p.set("notes", d.notes);
  return p.toString();
}

/** Reads a draft back from search params; null if the essential fields are missing. */
export function parseNewSessionDraft(
  params: Record<string, string | string[] | undefined>
): NewSessionDraft | null {
  const one = (k: string) => {
    const v = params[k];
    return typeof v === "string" ? v : undefined;
  };
  const workshopId = one("workshopId");
  const workshopRoleGroupId = one("workshopRoleGroupId");
  if (!workshopId || !workshopRoleGroupId) return null;
  const list = (k: string) => (one(k) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const int = (k: string) => {
    const n = parseInt(one(k) ?? "", 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  };
  return {
    workshopId,
    workshopRoleGroupId,
    checkedSlotIds: list("checkedSlotIds"),
    nom: one("nom") ?? "",
    sessionNumber: int("sessionNumber"),
    seanceNumber: int("seanceNumber"),
    notes: one("notes") || undefined,
    metierNoms: list("metiers"),
  };
}
