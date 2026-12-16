"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { CentreDirectoryRequest } from "@/server/queries/directory-booking";
import { cancelDirectoryRequest } from "./directory-requests.actions";
import {
  DIRECTORY_STATUT_CLASS,
  DIRECTORY_STATUT_LABEL,
  formatBookingRange,
  formatLocalDate,
} from "./format-booking";

/** "Mes demandes": requests sent by the referent's centre from the directory. */
export function MyDirectoryRequests({ requests }: { requests: CentreDirectoryRequest[] }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (requests.length === 0) return null;

  const onCancel = (id: string) => {
    if (!window.confirm("Annuler cette demande ? Le prestataire sera prévenu par email.")) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelDirectoryRequest({ id });
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <section className="px-4 md:px-8 pb-10 max-w-[1100px] mx-auto">
      <h2 className="text-lg font-semibold">Mes demandes</h2>
      {error && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="mt-4 space-y-3">
        {requests.map((r) => (
          <Card key={r.id} className="p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">
                {r.providerNom}
                {r.metierNom ? <span className="text-muted-foreground"> · {r.metierNom}</span> : null}
              </p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${DIRECTORY_STATUT_CLASS[r.statut] ?? ""}`}>
                {DIRECTORY_STATUT_LABEL[r.statut] ?? r.statut}
              </span>
            </div>
            <p className="mt-2 whitespace-pre-wrap">{r.besoin}</p>
            <p className="mt-2 text-muted-foreground">
              {r.statut === "confirmed" && r.startAt && r.endAt
                ? `Horaire fixé : ${formatBookingRange(r.startAt, r.endAt, r.timezone)}`
                : `Date souhaitée : ${formatLocalDate(r.preferredDate)}`}
              {r.lieu ? ` · ${r.lieu}` : ""}
            </p>
            {(r.statut === "pending" || r.statut === "confirmed") && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => onCancel(r.id)}
                disabled={isPending}
              >
                Annuler la demande
              </Button>
            )}
          </Card>
        ))}
      </div>
    </section>
  );
}
