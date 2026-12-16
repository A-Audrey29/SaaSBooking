/** Display helpers shared by the referent and provider directory screens. */

export const DIRECTORY_STATUT_LABEL: Record<string, string> = {
  pending: "En attente de réponse",
  confirmed: "Confirmée",
  refused: "Refusée",
  cancelled: "Annulée",
};

export const DIRECTORY_STATUT_CLASS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-green-100 text-green-800",
  refused: "bg-red-100 text-red-800",
  cancelled: "bg-gray-100 text-gray-700",
};

export { formatBookingRange, formatLocalDate } from "@/server/lib/zoned-time";
