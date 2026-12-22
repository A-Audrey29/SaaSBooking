import "server-only";

import { eq, isNull, isNotNull, and, or, count, min, sql, not, inArray } from "drizzle-orm";
import { db, schema } from "@/server/db/client";
import { canCentreUseWorkshop } from "@/server/lib/workshop-access";

export async function listWorkshopsForCentre(centreId: string) {
  const workshops = await db
    .select({
      id: schema.workshop.id,
      nom: schema.workshop.nom,
      seancesCount: schema.workshop.seancesCount,
      durationMin: schema.workshop.durationMin,
      typeId: schema.workshop.typeId,
      typeNom: schema.workshopType.nom,
    })
    .from(schema.workshop)
    .leftJoin(schema.workshopType, eq(schema.workshop.typeId, schema.workshopType.id))
    .leftJoin(schema.project, eq(schema.workshop.projectId, schema.project.id))
    .leftJoin(
      schema.projectCentre,
      and(
        eq(schema.projectCentre.projectId, schema.workshop.projectId),
        eq(schema.projectCentre.centreId, centreId)
      )
    )
    .where(
      and(
        isNull(schema.workshop.deletedAt),
        // Même règle que canCentreUseWorkshop (server/lib/workshop-access.ts) :
        // atelier privé du centre, ou atelier global d'un projet auquel le centre est rattaché.
        or(
          eq(schema.workshop.centreId, centreId),
          and(isNull(schema.workshop.centreId), isNotNull(schema.projectCentre.centreId))
        ),
        // Exclure les workshops dont le projet parent est soft-deleté
        or(isNull(schema.workshop.projectId), isNull(schema.project.deletedAt))
      )
    )
    .orderBy(schema.workshop.nom);

  // Charger les rôles du premier groupe pour chaque typeId distinct
  // pour les afficher dans les cards sans interaction
  const typeIds = [...new Set(workshops.map((w) => w.typeId).filter(Boolean))] as string[];

  const rolesByType = new Map<string, { nom: string; isOptional: boolean; color: string | null }[]>();

  if (typeIds.length > 0) {
    for (const typeId of typeIds) {
      const groups = await db.query.workshopRoleGroup.findMany({
        where: (wrg, { eq, isNull, and }) =>
          and(eq(wrg.workshopTypeId, typeId), isNull(wrg.deletedAt)),
        orderBy: (wrg, { asc }) => [asc(wrg.ordre)],
        limit: 1,
        with: {
          workshopRoleSlots: {
            where: (wrs, { isNull }) => isNull(wrs.deletedAt),
            orderBy: (wrs, { asc }) => [asc(wrs.ordre)],
            with: { metier: { columns: { nom: true, color: true } } },
          },
        },
      });

      if (groups[0]) {
        rolesByType.set(typeId, groups[0].workshopRoleSlots.map((s) => ({
          nom: s.metier.nom,
          isOptional: s.isOptional,
          color: s.metier.color ?? null,
        })));
      }
    }
  }

  return workshops.map((w) => ({
    ...w,
    defaultRoles: w.typeId ? (rolesByType.get(w.typeId) ?? []) : [],
  }));
}

/**
 * Distinct métier names required by the given workshop types, across ALL their role groups
 * (listWorkshopsForCentre only reads the first group, for display).
 */
export async function listMetierNomsForWorkshopTypes(typeIds: readonly string[]): Promise<string[]> {
  if (typeIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ nom: schema.metier.nom })
    .from(schema.workshopRoleSlot)
    .innerJoin(
      schema.workshopRoleGroup,
      eq(schema.workshopRoleSlot.workshopRoleGroupId, schema.workshopRoleGroup.id)
    )
    .innerJoin(schema.metier, eq(schema.workshopRoleSlot.metierId, schema.metier.id))
    .where(
      and(
        inArray(schema.workshopRoleGroup.workshopTypeId, [...typeIds]),
        isNull(schema.workshopRoleGroup.deletedAt),
        isNull(schema.workshopRoleSlot.deletedAt)
      )
    );
  return rows.map((r) => r.nom);
}

export type WorkshopForCentre = Awaited<ReturnType<typeof listWorkshopsForCentre>>[number];

export async function getRoleGroupsForWorkshopType(workshopTypeId: string) {
  const groups = await db.query.workshopRoleGroup.findMany({
    where: (wrg, { eq, isNull, and }) =>
      and(eq(wrg.workshopTypeId, workshopTypeId), isNull(wrg.deletedAt)),
    orderBy: (wrg, { asc }) => [asc(wrg.ordre)],
    with: {
      workshopRoleSlots: {
        where: (wrs, { isNull }) => isNull(wrs.deletedAt),
        orderBy: (wrs, { asc }) => [asc(wrs.ordre)],
        with: {
          metier: {
            columns: { id: true, nom: true, color: true },
          },
        },
      },
    },
  });

  return groups;
}

export async function listSessionGroupsForCentre(centreId: string) {
  const rows = await db
    .select({
      id: schema.sessionGroup.id,
      nom: schema.sessionGroup.nom,
      centreId: schema.sessionGroup.centreId,
      sessionNumber: schema.sessionGroup.sessionNumber,
      seanceNumber: schema.sessionGroup.seanceNumber,
      createdAt: schema.sessionGroup.createdAt,
      workshopNom: schema.workshop.nom,
      typeNom: schema.workshopType.nom,
      occurrencesCount: count(schema.occurrence.id),
      prochaineDateAt: min(schema.occurrence.startAt),
      prochaineDateEndAt: min(schema.occurrence.endAt),
    })
    .from(schema.sessionGroup)
    .innerJoin(schema.workshop, eq(schema.sessionGroup.workshopId, schema.workshop.id))
    .leftJoin(schema.workshopType, eq(schema.workshop.typeId, schema.workshopType.id))
    .leftJoin(
      schema.occurrence,
      and(
        eq(schema.occurrence.sessionGroupId, schema.sessionGroup.id),
        isNull(schema.occurrence.deletedAt)
      )
    )
    .where(
      and(
        eq(schema.sessionGroup.centreId, centreId),
        isNull(schema.sessionGroup.deletedAt)
      )
    )
    .groupBy(
      schema.sessionGroup.id,
      schema.sessionGroup.nom,
      schema.sessionGroup.centreId,
      schema.sessionGroup.sessionNumber,
      schema.sessionGroup.seanceNumber,
      schema.sessionGroup.createdAt,
      schema.workshop.nom,
      schema.workshopType.nom
    )
    .orderBy(min(schema.occurrence.startAt));

  // Fetch ticket_slot statut counts per session_group
  const slotCounts = await db.execute(sql`
    SELECT
      sg.id AS session_group_id,
      ts.statut,
      COUNT(*)::int AS cnt
    FROM session_group sg
    JOIN occurrence o ON o.session_group_id = sg.id AND o.deleted_at IS NULL
    JOIN ticket t ON t.occurrence_id = o.id AND t.deleted_at IS NULL
    JOIN ticket_slot ts ON ts.ticket_id = t.id AND ts.deleted_at IS NULL
    WHERE sg.centre_id = ${centreId}
      AND sg.deleted_at IS NULL
    GROUP BY sg.id, ts.statut
  `);

  type StatutMap = Record<string, number>;
  const statutsBySg: Record<string, StatutMap> = {};
  for (const row of slotCounts.rows as { session_group_id: string; statut: string; cnt: number }[]) {
    if (!statutsBySg[row.session_group_id]) statutsBySg[row.session_group_id] = {};
    statutsBySg[row.session_group_id][row.statut] = row.cnt;
  }

  return rows.map((r) => {
    const statuts = statutsBySg[r.id] ?? {};
    return {
      ...r,
      statutsAgreges: {
        empty: statuts["empty"] ?? 0,
        pending: statuts["pending"] ?? 0,
        confirmed: statuts["confirmed"] ?? 0,
        refused: statuts["refused"] ?? 0,
        skipped: statuts["skipped"] ?? 0,
        cancelled: statuts["cancelled"] ?? 0,
      },
    };
  });
}

export type SessionGroupListItem = Awaited<ReturnType<typeof listSessionGroupsForCentre>>[number];

export async function getSessionGroupDetail(sessionGroupId: string, centreId: string) {
  // Fetch session_group + workshop + workshopType
  const [sg] = await db
    .select({
      id: schema.sessionGroup.id,
      nom: schema.sessionGroup.nom,
      centreId: schema.sessionGroup.centreId,
      notes: schema.sessionGroup.notes,
      workshopNom: schema.workshop.nom,
      workshopDurationMin: schema.workshop.durationMin,
      typeNom: schema.workshopType.nom,
      workshopProjectId: schema.workshop.projectId,
    })
    .from(schema.sessionGroup)
    .innerJoin(schema.workshop, eq(schema.sessionGroup.workshopId, schema.workshop.id))
    .leftJoin(schema.workshopType, eq(schema.workshop.typeId, schema.workshopType.id))
    .where(
      and(
        eq(schema.sessionGroup.id, sessionGroupId),
        eq(schema.sessionGroup.centreId, centreId),
        isNull(schema.sessionGroup.deletedAt)
      )
    );

  if (!sg) return null;

  // Fetch occurrences
  const occurrences = await db
    .select({
      id: schema.occurrence.id,
      index: schema.occurrence.index,
      startAt: schema.occurrence.startAt,
      endAt: schema.occurrence.endAt,
      lieu: schema.occurrence.lieu,
      salle: schema.occurrence.salle,
      notes: schema.occurrence.notes,
      statut: schema.occurrence.statut,
    })
    .from(schema.occurrence)
    .where(
      and(
        eq(schema.occurrence.sessionGroupId, sessionGroupId),
        isNull(schema.occurrence.deletedAt)
      )
    )
    .orderBy(schema.occurrence.index);

  if (occurrences.length === 0) {
    return { ...sg, occurrences: [] };
  }

  const occurrenceIds = occurrences.map((o) => o.id);

  // Fetch tickets for those occurrences
  const tickets = await db
    .select({ id: schema.ticket.id, occurrenceId: schema.ticket.occurrenceId, statut: schema.ticket.statut })
    .from(schema.ticket)
    .where(and(
      sql`${schema.ticket.occurrenceId} = ANY(${sql`ARRAY[${sql.join(occurrenceIds.map(id => sql`${id}::uuid`), sql`, `)}]`})`,
      isNull(schema.ticket.deletedAt)
    ));

  const ticketIds = tickets.map((t) => t.id);

  // Fetch ticket_slots + provider
  const slots = ticketIds.length === 0 ? [] : await db
    .select({
      id: schema.ticketSlot.id,
      ticketId: schema.ticketSlot.ticketId,
      providerRole: schema.ticketSlot.providerRole,
      statut: schema.ticketSlot.statut,
      sentAt: schema.ticketSlot.sentAt,
      respondedAt: schema.ticketSlot.respondedAt,
      providerId: schema.provider.id,
      providerNom: schema.provider.nom,
      providerVille: schema.provider.ville,
    })
    .from(schema.ticketSlot)
    .leftJoin(schema.provider, eq(schema.ticketSlot.providerId, schema.provider.id))
    .where(
      and(
        sql`${schema.ticketSlot.ticketId} = ANY(${sql`ARRAY[${sql.join(ticketIds.map(id => sql`${id}::uuid`), sql`, `)}]`})`,
        isNull(schema.ticketSlot.deletedAt)
      )
    )
    .orderBy(schema.ticketSlot.createdAt);

  // Index tickets by occurrenceId, slots by ticketId
  const ticketByOccurrence = new Map(tickets.map((t) => [t.occurrenceId, t]));
  const slotsByTicket = new Map<string, typeof slots>();
  for (const slot of slots) {
    const arr = slotsByTicket.get(slot.ticketId) ?? [];
    arr.push(slot);
    slotsByTicket.set(slot.ticketId, arr);
  }

  return {
    ...sg,
    occurrences: occurrences.map((occ) => {
      const ticket = ticketByOccurrence.get(occ.id) ?? null;
      return {
        ...occ,
        ticket: ticket
          ? {
              id: ticket.id,
              statut: ticket.statut,
              slots: (slotsByTicket.get(ticket.id) ?? []).map((s) => ({
                id: s.id,
                providerRole: s.providerRole,
                statut: s.statut,
                sentAt: s.sentAt,
                respondedAt: s.respondedAt,
                provider: s.providerId
                  ? { id: s.providerId, nom: s.providerNom!, ville: s.providerVille }
                  : null,
              })),
            }
          : null,
      };
    }),
  };
}

export type SessionGroupDetail = NonNullable<Awaited<ReturnType<typeof getSessionGroupDetail>>>;

export async function listSessionGroupsForProject(projectId: string) {
  const rows = await db
    .select({
      id: schema.sessionGroup.id,
      nom: schema.sessionGroup.nom,
      centreId: schema.sessionGroup.centreId,
      centreNom: schema.centre.nom,
      sessionNumber: schema.sessionGroup.sessionNumber,
      seanceNumber: schema.sessionGroup.seanceNumber,
      createdAt: schema.sessionGroup.createdAt,
      workshopNom: schema.workshop.nom,
      typeNom: schema.workshopType.nom,
    })
    .from(schema.sessionGroup)
    .innerJoin(schema.workshop, eq(schema.sessionGroup.workshopId, schema.workshop.id))
    .innerJoin(schema.centre, eq(schema.sessionGroup.centreId, schema.centre.id))
    .leftJoin(schema.workshopType, eq(schema.workshop.typeId, schema.workshopType.id))
    .where(
      and(
        eq(schema.workshop.projectId, projectId),
        isNull(schema.sessionGroup.deletedAt),
        isNull(schema.workshop.deletedAt)
      )
    )
    .orderBy(schema.sessionGroup.createdAt);

  const sessionGroupIds = rows.map((r) => r.id);

  if (sessionGroupIds.length === 0) return [];

  // Aggregate ticket_slot statuts per session_group
  const slotCounts = await db.execute(sql`
    SELECT
      sg.id AS session_group_id,
      ts.statut,
      COUNT(*)::int AS cnt
    FROM session_group sg
    JOIN workshop w ON w.id = sg.workshop_id AND w.deleted_at IS NULL
    JOIN occurrence o ON o.session_group_id = sg.id AND o.deleted_at IS NULL
    JOIN ticket t ON t.occurrence_id = o.id AND t.deleted_at IS NULL
    JOIN ticket_slot ts ON ts.ticket_id = t.id AND ts.deleted_at IS NULL
    WHERE w.project_id = ${projectId}
      AND sg.deleted_at IS NULL
    GROUP BY sg.id, ts.statut
  `);

  // Fetch provider names (pending/confirmed slots) per session_group
  const providerRows = await db.execute(sql`
    SELECT DISTINCT
      sg.id AS session_group_id,
      p.nom AS provider_nom
    FROM session_group sg
    JOIN workshop w ON w.id = sg.workshop_id AND w.deleted_at IS NULL
    JOIN occurrence o ON o.session_group_id = sg.id AND o.deleted_at IS NULL
    JOIN ticket t ON t.occurrence_id = o.id AND t.deleted_at IS NULL
    JOIN ticket_slot ts ON ts.ticket_id = t.id AND ts.deleted_at IS NULL AND ts.statut IN ('pending', 'confirmed')
    JOIN provider p ON p.id = ts.provider_id AND p.deleted_at IS NULL
    WHERE w.project_id = ${projectId}
      AND sg.deleted_at IS NULL
  `);

  type StatutMap = Record<string, number>;
  const statutsBySg: Record<string, StatutMap> = {};
  for (const row of slotCounts.rows as { session_group_id: string; statut: string; cnt: number }[]) {
    if (!statutsBySg[row.session_group_id]) statutsBySg[row.session_group_id] = {};
    statutsBySg[row.session_group_id][row.statut] = row.cnt;
  }

  const providersBySg: Record<string, string[]> = {};
  for (const row of providerRows.rows as { session_group_id: string; provider_nom: string }[]) {
    if (!providersBySg[row.session_group_id]) providersBySg[row.session_group_id] = [];
    providersBySg[row.session_group_id].push(row.provider_nom);
  }

  return rows.map((r) => {
    const statuts = statutsBySg[r.id] ?? {};
    return {
      ...r,
      providerNoms: providersBySg[r.id] ?? [],
      statutsAgreges: {
        empty: statuts["empty"] ?? 0,
        pending: statuts["pending"] ?? 0,
        confirmed: statuts["confirmed"] ?? 0,
        refused: statuts["refused"] ?? 0,
        skipped: statuts["skipped"] ?? 0,
        cancelled: statuts["cancelled"] ?? 0,
      },
    };
  });
}

export type ProjectSessionListItem = Awaited<ReturnType<typeof listSessionGroupsForProject>>[number];

/**
 * Loads a workshop only if the given centre may book it (see canCentreUseWorkshop).
 * Returns null when the workshop does not exist OR the centre has no access:
 * callers answer the same "not found" in both cases.
 */
export async function getWorkshopForCentre(workshopId: string, centreId: string) {
  const [row] = await db
    .select({
      id: schema.workshop.id,
      nom: schema.workshop.nom,
      seancesCount: schema.workshop.seancesCount,
      durationMin: schema.workshop.durationMin,
      typeId: schema.workshop.typeId,
      typeNom: schema.workshopType.nom,
      centreId: schema.workshop.centreId,
      workshopDeletedAt: schema.workshop.deletedAt,
      projectDeletedAt: schema.project.deletedAt,
      linkedCentreId: schema.projectCentre.centreId,
    })
    .from(schema.workshop)
    .leftJoin(schema.workshopType, eq(schema.workshop.typeId, schema.workshopType.id))
    .leftJoin(schema.project, eq(schema.workshop.projectId, schema.project.id))
    .leftJoin(
      schema.projectCentre,
      and(
        eq(schema.projectCentre.projectId, schema.workshop.projectId),
        eq(schema.projectCentre.centreId, centreId)
      )
    )
    .where(eq(schema.workshop.id, workshopId));

  if (!row) return null;

  const allowed = canCentreUseWorkshop(
    {
      workshopCentreId: row.centreId,
      workshopDeleted: row.workshopDeletedAt !== null,
      projectDeleted: row.projectDeletedAt !== null,
      centreLinkedToProject: row.linkedCentreId !== null,
    },
    centreId
  );
  if (!allowed) return null;

  return {
    id: row.id,
    nom: row.nom,
    seancesCount: row.seancesCount,
    durationMin: row.durationMin,
    typeId: row.typeId,
    typeNom: row.typeNom,
    centreId: row.centreId,
  };
}
