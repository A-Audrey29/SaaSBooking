import "server-only";

import { deliverEmail, type DeliverEmailResult } from "@/server/lib/email";
import { formatLocalDate } from "@/server/lib/zoned-time";

interface Params {
  to: string;
  providerName: string;
  centreName: string;
  preferredDate: string; // YYYY-MM-DD (local date)
}

/** Provider is told a member centre sent a request from the directory. */
export async function sendDirectoryRequestEmail({
  to,
  providerName,
  centreName,
  preferredDate,
}: Params): Promise<DeliverEmailResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://resapresta.fr";
  const dateStr = formatLocalDate(preferredDate);

  const text = `Bonjour ${providerName},

${centreName} vous a envoyé une demande d'intervention depuis l'annuaire RésaPresta, pour le ${dateStr} si possible.

Connectez-vous pour lire le besoin, puis confirmer en fixant l'horaire ou refuser :
${appUrl}/pro/missions

---

L'équipe RésaPresta — FEVES`;

  return deliverEmail({
    type: "directory_request",
    to,
    subject: `Annuaire RésaPresta — Nouvelle demande de ${centreName}`,
    text,
  });
}

/** Provider is told the centre cancelled its request (pending or already confirmed). */
export async function sendDirectoryCancellationEmail({
  to,
  providerName,
  centreName,
  preferredDate,
}: Params): Promise<DeliverEmailResult> {
  const text = `Bonjour ${providerName},

${centreName} a annulé sa demande d'intervention (date souhaitée : ${formatLocalDate(preferredDate)}).
Le créneau éventuellement fixé est libéré.

---

L'équipe RésaPresta — FEVES`;

  return deliverEmail({
    type: "directory_cancellation",
    to,
    subject: `Annuaire RésaPresta — Demande annulée par ${centreName}`,
    text,
  });
}
