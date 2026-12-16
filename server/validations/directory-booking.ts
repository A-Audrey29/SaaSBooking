import { z } from "zod";

/** Referent → provider: a need and a wished date. */
export const CreateDirectoryRequestSchema = z.object({
  providerId: z.string().uuid(),
  besoin: z
    .string()
    .trim()
    .min(10, "Décrivez votre besoin en quelques mots (10 caractères minimum)")
    .max(2000, "2000 caractères maximum"),
  lieu: z.string().trim().max(300, "300 caractères maximum").optional(),
  preferredDate: z.string().date("Date invalide"),
});
export type CreateDirectoryRequestInput = z.infer<typeof CreateDirectoryRequestSchema>;

/** Provider confirms: fixes the local date, start time and duration. */
export const ConfirmDirectoryRequestSchema = z.object({
  id: z.string().uuid(),
  date: z.string().date("Date invalide"),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure invalide (HH:MM)"),
  durationMin: z.coerce
    .number()
    .int()
    .min(15, "15 minutes minimum")
    .max(720, "12 heures maximum"),
});
export type ConfirmDirectoryRequestInput = z.infer<typeof ConfirmDirectoryRequestSchema>;

export const DirectoryRequestIdSchema = z.object({ id: z.string().uuid() });
