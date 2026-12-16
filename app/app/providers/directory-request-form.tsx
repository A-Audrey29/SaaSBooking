"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDirectoryRequest } from "./directory-requests.actions";

interface Props {
  providerId: string;
  providerNom: string;
}

/** "Demander une intervention": need + place + wished date. The provider fixes the time. */
export function DirectoryRequestForm({ providerId, providerNom }: Props) {
  const [open, setOpen] = useState(false);
  const [besoin, setBesoin] = useState("");
  const [lieu, setLieu] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (sent) {
    return (
      <p className="rounded-md bg-green-50 p-3 text-sm text-green-800" role="status">
        Demande envoyée. {providerNom} va fixer l&apos;horaire et vous répondre par email. Suivez-la dans
        « Mes demandes », en bas de l&apos;annuaire.
      </p>
    );
  }

  if (!open) {
    return (
      <Button className="w-full" onClick={() => setOpen(true)}>
        Demander une intervention
      </Button>
    );
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createDirectoryRequest({
        providerId,
        besoin,
        lieu: lieu || undefined,
        preferredDate,
      });
      if (result.ok) setSent(true);
      else setError(result.error);
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border p-4">
      <p className="text-sm font-medium">Demander une intervention</p>
      <div className="space-y-1.5">
        <Label htmlFor="besoin">Votre besoin</Label>
        <Textarea
          id="besoin"
          value={besoin}
          onChange={(e) => setBesoin(e.target.value)}
          placeholder="Ex. : atelier parentalité pour 8 parents, salle disponible le matin"
          rows={4}
          required
          maxLength={2000}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="lieu">Lieu (facultatif)</Label>
        <Input id="lieu" value={lieu} onChange={(e) => setLieu(e.target.value)} maxLength={300} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="preferredDate">Date souhaitée</Label>
        <Input
          id="preferredDate"
          type="date"
          value={preferredDate}
          onChange={(e) => setPreferredDate(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">Le prestataire fixe l&apos;horaire et la durée.</p>
      </div>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
          Annuler
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Envoi…" : "Envoyer la demande"}
        </Button>
      </div>
    </form>
  );
}
