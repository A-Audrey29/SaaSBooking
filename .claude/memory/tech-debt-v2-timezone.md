---
name: tech-debt-v2-timezone
description: Dette technique timezone — 3 approches incohérentes pour afficher UTC→local. Safe V1 (Guadeloupe uniquement), bloquant V2 (France métro).
metadata:
  type: project
---

# Dette technique : timezone inconsistante

**Décision :** reporter en V2. V1 = Guadeloupe uniquement (UTC-4, pas de DST) → aucun bug visible tant que tous les browsers sont à UTC-4.

**Why :** Audrey confirmé 2026-06-25 : tous testeurs V1 en Guadeloupe.

**How to apply :** Avant d'ouvrir V2 à France métro, implémenter `centreDate()` (voir plan ci-dessous) et migrer les 3 fichiers incriminés.

---

## État actuel — 3 approches coexistantes

| Fichier | Approche | TZ explicite | Statut |
|---------|----------|-------------|--------|
| `app/pro/dispos/lib/dates.ts` | offset UTC-4 manuel (`GP_OFFSET_MS`) | Oui (hardcodé) | ⚠️ Dette multi-TZ |
| `app/app/sessions-list-client.tsx` | `Intl.DateTimeFormat` | ✓ `America/Guadeloupe` | OK |
| `app/app/sessions/[id]/session-detail-client.tsx` | `Intl.DateTimeFormat` | ✓ `America/Guadeloupe` | OK |
| `app/pro/missions/missions-client.tsx` | `Intl.DateTimeFormat` | ✓ `America/Guadeloupe` | OK |
| `app/app/calendar/calendar-view.tsx` | `.toLocaleDateString()` | ✗ browser TZ | 🔴 Bug si browser ≠ UTC-4 |
| `app/app/availability/availability-referent-client.tsx` | `.toLocaleTimeString()` + `getHours()` | ✗ browser TZ | 🔴 Bug si browser ≠ UTC-4 |
| `server/emails/send-assignment.ts` | `Intl.DateTimeFormat` | ✓ `America/Guadeloupe` | OK |
| `server/emails/send-cancellation.ts` | `Intl.DateTimeFormat` | ✓ `America/Guadeloupe` | OK |

---

## Problèmes précis

### 1. `app/pro/dispos/lib/dates.ts` — offset hardcodé
```typescript
const GP_OFFSET_MS = 4 * 60 * 60 * 1000; // UTC-4 hardcodé
```
Correct pour Guadeloupe (pas de DST). Casse silencieusement si centre en France métro (UTC+1/UTC+2 selon saison).

### 2. `app/app/calendar/calendar-view.tsx` — groupByDay() en browser TZ
```typescript
// lignes 57-59 — comparaison en heure locale browser
return d.getFullYear() === day.getFullYear() &&
       d.getMonth() === day.getMonth() &&
       d.getDate() === day.getDate();
```
Un événement à 23h UTC s'affiche le lendemain si browser UTC+2.

### 3. `app/app/availability/availability-referent-client.tsx` — grille en browser TZ
```typescript
// ligne 48 — heure décimale pour positionnement grille
function decimalHour(d: Date): number {
  return d.getHours() + d.getMinutes() / 60; // browser TZ, pas GP
}
// ligne 52 — formatage temps
function fmtTime(d: Date) {
  return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); // browser TZ
}
```

---

## Plan de fix V2

### Étape 1 — Utility centralisée `lib/tz.ts`

Créer `/lib/tz.ts` (ou `/app/lib/tz.ts`) :

```typescript
// Convertit un instant UTC en composants wall-clock pour une timezone IANA donnée.
// Remplace gpParts() (offset hardcodé) et tous les .toLocale*() sans timezone.

export function tzParts(date: Date, timezone: string) {
  const fmt = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map(p => [p.type, p.value]));
  return {
    y: +parts.year,
    mo: +parts.month - 1,   // 0-based
    d: +parts.day,
    h: +parts.hour % 24,    // 24 → 0 correction
    mi: +parts.minute,
    dow: new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day)).getUTCDay(),
  };
}

export function fmtTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", timeZone: timezone,
  }).format(date);
}

export function isSameDay(a: Date, b: Date, timezone: string): boolean {
  const pa = tzParts(a, timezone);
  const pb = tzParts(b, timezone);
  return pa.y === pb.y && pa.mo === pb.mo && pa.d === pb.d;
}

export function decimalHour(date: Date, timezone: string): number {
  const p = tzParts(date, timezone);
  return p.h + p.mi / 60;
}
```

### Étape 2 — Migrer `dates.ts` provider

Remplacer `gpParts()` par `tzParts(date, centreTimezone)`. Passer `centreTimezone` en prop depuis le server component qui a accès à `centre.timezone`.

### Étape 3 — Migrer `calendar-view.tsx`

Ajouter prop `timezone: string`, remplacer `groupByDay()` pour utiliser `isSameDay(d, day, timezone)` et `fmtTime(date, timezone)`.

### Étape 4 — Migrer `availability-referent-client.tsx`

Ajouter prop `timezone: string`, remplacer `decimalHour()` et `fmtTime()` locaux par ceux de `lib/tz.ts`.

### Étape 5 — Passer `centre.timezone` depuis les server components

Chaque page qui rend un composant calendrier doit lire `centre.timezone` depuis la DB et le passer en prop. La valeur ne vient jamais du client.

---

## Pourquoi pas DST pour Guadeloupe

Guadeloupe = `America/Guadeloupe` = UTC-4 permanent, **aucun DST**. Le décalage "-6h" observé est la différence vue depuis un browser France métro (UTC+2) : 2h - (-4h) = 6h. Pas un bug DST, un bug de browser TZ non explicite.

France métro en revanche : UTC+1 (hiver) / UTC+2 (été, DST). Fix V2 indispensable avant ouverture France.
