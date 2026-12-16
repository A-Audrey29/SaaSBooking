import "server-only";

import { deliverEmail, type DeliverEmailResult } from "@/server/lib/email";
import { formatBookingRange } from "@/server/lib/zoned-time";

type Params =
  | {
      to: string;
      providerName: string;
      decision: "confirmed";
      startAt: Date;
      endAt: Date;
      timeZone: string; // centre.timezone
    }
  | { to: string; providerName: string; decision: "refused" };

/** Referent is told the provider confirmed (with the time fixed) or refused. */
export async function sendDirectoryResponseEmail(params: Params): Promise<DeliverEmailResult> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://resapresta.fr";

  const detail =
    params.decision === "confirmed"
      ? `${params.providerName} a confirmé votre demande : ${formatBookingRange(params.startAt, params.endAt, params.timeZone)}.`
      : `${params.providerName} ne peut pas donner suite à votre demande. Vous pouvez contacter un autre prestataire depuis l'annuaire.`;

  const text = `Bonjour,

${detail}

Vos demandes :
${appUrl}/app/providers

---

L'équipe RésaPresta — FEVES`;

  return deliverEmail({
    type: "directory_response",
    to: params.to,
    subject:
      params.decision === "confirmed"
        ? `Annuaire RésaPresta — ${params.providerName} a confirmé`
        : `Annuaire RésaPresta — ${params.providerName} a refusé`,
    text,
  });
}
