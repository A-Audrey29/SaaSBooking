"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ProviderDirectoryRequest } from "@/server/queries/directory-booking";
import {
  DIRECTORY_STATUT_CLASS,
  DIRECTORY_STATUT_LABEL,
  formatBookingRange,
  formatLocalDate,
} from "@/app/app/providers/format-booking";
import { confirmDirectoryRequest, refuseDirectoryRequest } from "./directory.actions";

/** "Demandes annuaire": requests received from member centres via the directory. */
export function DirectoryRequestsSection({ requests }: { requests: ProviderDirectoryRequest[] }) {
  const pending = requests.filter((r) => r.statut === "pending");
  const others = requests.filter((r) => r.statut !== "pending");

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">Demandes annuaire</h2>
      <p className="text-sm text-muted-foreground mt-1">
        Demandes des structures membres. Pour confirmer, fixez l&apos;horaire et la durée.
      </p>
      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground mt-4">Aucune demande pour le moment.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {pending.map((r) => (
            <RequestCard key={r.id} request={r} />
          ))}
          {others.map((r) => (
            <RequestCard key={r.id} request={r} />
          ))}
        </div>
      )}
    </section>
  );
}

function RequestCard({ request: r }: { request: ProviderDirectoryRequest }) {
  return (
    <div className="rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{r.centreNom}</p>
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
      <p className="mt-1 text-muted-foreground">
        Contact : {r.requesterName ?? "référent"}
        {r.requesterEmail ? (
          <>
            {" · "}
            <a className="text-primary underline underline-offset-2" href={`mailto:${r.requesterEmail}`}>
              {r.requesterEmail}
            </a>
          </>
        ) : null}
        {r.centreTelephone ? (
          <>
            {" · "}
            <a className="text-primary underline underline-offset-2" href={`tel:${r.centreTelephone.replace(/\s+/g, "")}`}>
              {r.centreTelephone}
            </a>
          </>
        ) : null}
      </p>
      {r.statut === "pending" && <AnswerForm request={r} />}
    </div>
  );
}

function AnswerForm({ request }: { request: ProviderDirectoryRequest }) {
  const [date, setDate] = useState(request.preferredDate);
  const [startTime, setStartTime] = useState("09:00");
  const [durationMin, setDurationMin] = useState("90");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const onConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await confirmDirectoryRequest({
        id: request.id,
        date,
        startTime,
        durationMin: Number(durationMin),
      });
      if (!result.ok) setError(result.error);
    });
  };

  const onRefuse = () => {
    if (!window.confirm("Refuser cette demande ? La structure sera prévenue par email.")) return;
    setError(null);
    startTransition(async () => {
      const result = await refuseDirectoryRequest({ id: request.id });
      if (!result.ok) setError(result.error);
    });
  };

  const idPrefix = `req-${request.id}`;
  return (
    <form onSubmit={onConfirm} className="mt-4 space-y-3 border-t pt-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-date`}>Date</Label>
          <Input id={`${idPrefix}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-time`}>Heure de début</Label>
          <Input
            id={`${idPrefix}-time`}
            type="time"
            step={900}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-duration`}>Durée (minutes)</Label>
          <Input
            id={`${idPrefix}-duration`}
            type="number"
            min={15}
            max={720}
            step={15}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            required
          />
        </div>
      </div>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Enregistrement…" : "Confirmer cet horaire"}
        </Button>
        <Button type="button" variant="outline" onClick={onRefuse} disabled={isPending}>
          Refuser
        </Button>
      </div>
    </form>
  );
}
