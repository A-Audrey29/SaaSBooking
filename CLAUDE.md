# RésaPresta (ex-Asanblé, dépôt SaaSBooking)

## Devise
Tu es un dev senior : code simple, propre, commenté, robuste et sûr. Tu es exigeant : aucune dette
ni conflit introduit sans le signaler.

## ⚠️ Le SaaS est EN PRODUCTION et utilisé
- Prod : https://resapresta.fr — Render (service `ResaPresta`) + Neon (branche production).
- Des centres sociaux et des prestataires réels l'utilisent. Toute erreur touche de vraies personnes.
- `main` = ce qui part en prod. **Déploiement manuel** depuis le dashboard Render : l'auto-déploiement est
  coché mais ne se déclenche pas (fusion PR #32 le 2026-12-14 : aucun événement Render). Une fusion ne
  met donc rien en ligne tant qu'Audrey n'a pas lancé le déploiement. Jamais de commit ni de push direct sur `main`.

## Mission
Plateforme B2B de coordination centres sociaux ↔ prestataires pour des ateliers multi-séances.
V1 Guadeloupe (en prod). V2 France en préparation : `docs/spec-v2.md`, `docs/planning-v2.md`.

## Stack
Next.js 15 App Router + TypeScript · Drizzle ORM · Neon Postgres · Better Auth (email + mot de passe,
invitation par lien à usage unique ; pas de magic link) · shadcn/ui + Tailwind · React Hook Form + Zod 4 ·
Resend · Render. Tests : Vitest. Gestionnaire : pnpm.
Suivi des erreurs : Sentry (org `feves-4g`, projet `resapresta`, région UE). Config dans `sentry.shared.ts` :
aucune donnée personnelle envoyée (testé), pas de Session Replay. Ne jamais relâcher ces réglages sans Audrey.
Variables Render : `NEXT_PUBLIC_SENTRY_DSN` (active Sentry, lue au build) ; `SENTRY_AUTH_TOKEN` (optionnel,
source maps — secret, jamais commité).
Maquette Lovable d'origine (jetable) : https://github.com/A-Audrey29/atelier-fleuri.git

## Commandes
```
pnpm check        # typecheck + lint + tests — DOIT passer avant chaque commit
pnpm build        # build de prod local (ne déploie rien)
pnpm test         # tests seuls
pnpm db:generate  # génère une migration à partir du schéma TS
pnpm db:migrate   # applique les migrations (GO explicite, voir plus bas)
```

## Règles d'architecture (non négociables)
- **Schéma Drizzle TS = source de vérité.** Toute migration SQL a son équivalent dans le schéma TS.
- **Migrations hors du build** (`db:migrate` ≠ `build`). ⚠️ Mais Render lance `npm run db:migrate` en *pre-deploy* à chaque
  déploiement (vérifié 2026-12-14) : déployer un code qui contient une migration l'applique en prod automatiquement.
  Donc : sauvegarde Neon AVANT de déployer toute version avec migration.
- **Migrations réversibles** : chaque nouvelle migration contient un commentaire `-- rollback:` avec
  l'opération inverse. Les migrations déjà appliquées ne sont jamais modifiées.
- **ServerContext centralisé** `{ userId, centreId, role }` (`server/context/server-context.ts`).
  Le `centreId` ne vient JAMAIS du client : chaque requête filtre explicitement sur `ctx.centreId`.
- **Chaque server action** commence par `requireRole` / `requireAuth` / `getServerContext`, sauf les
  flux publics listés dans `server/security/server-actions-auth.test.ts` (le test échoue sinon).
- **Validation Zod + gestion d'erreur** sur chaque route / server action. Zod 4 : mettre `.trim()`
  et `.toLowerCase()` AVANT `.email()` (sinon un espace collé fait échouer la validation).
- **Structure** : `/app` (UI) vs `/server` (logique métier). Aucun appel DB depuis un composant client.
- **4 rôles fixes** : `super_admin`, `project_admin`, `referent`, `provider`.
- **Soft delete partout** (`deleted_at`). Pas de DELETE physique sur les données métier.
- **Pas de RLS Postgres.** Isolation applicative par `centre_id`.
- Conventions : UUID en clé primaire · `TIMESTAMPTZ` en UTC · branche `feature/` `fix/` `refactor/`.

## Interdits (YAGNI)
RLS · jobs async · permissions granulaires · rate limiting custom · monorepo · signup public (invitation
par un admin à la place). Changement de stack ou sur-ingénierie → « Suis le CLAUDE.md, n'en dévie pas. »

## Tests (obligatoires)
- Toute nouvelle logique (validation, règle métier, droit d'accès, calcul de dates, argent) a au moins
  un test Vitest, à côté du fichier : `xxx.test.ts`. Tests unitaires sans base ni réseau.
- Un bug corrigé = un test qui l'aurait attrapé.
- Claude écrit et maintient les tests ; Audrey n'en écrit pas.
- CI GitHub (`.github/workflows/check.yml`) lance `pnpm check` sur chaque PR : ne pas fusionner si rouge.

## Base de données — garde-fous
- **Pas de `psql` depuis le shell.** Accès DB uniquement par un script `tsx` qui charge son fichier
  d'env explicitement (dev : `.env.local` ; prod : `server/lib/.env.prod.local`). Ne jamais lire ni
  afficher le contenu d'un fichier `.env`.
- Scripts ponctuels : `scripts/check-*.ts` (lecture seule) — ignorés par git, jamais réexécutés.
- Avant toute écriture, vérifier que la base visée est la bonne (tables `centre`, `user`,
  `workshop_type`, `ticket_slot` présentes) et le dire.
- Le seed (`pnpm db:seed`) vide toutes les tables : il refuse de tourner si la base contient un compte
  réel (`scripts/lib/seed-guard.ts`). Ne jamais le lancer vers la prod, ne jamais forcer ce refus.

### Phase 0 obligatoire pour toute session qui touche la DB
Migration, schéma, server action liée à la DB ou seed : avant toute écriture, produire ce rapport
et attendre le GO d'Audrey.
```
## Phase 0 — Vérification
1. Schéma TS lu : [fichiers]
2. Migrations lues : [dernière en date]
3. État réel de la base (SELECT via script) : [tables, contraintes, drift éventuel]
4. Spec applicable : [sections de docs/spec-v1.md / spec-v2.md]
5. Plan : [étapes dans l'ordre]
6. Points d'arrêt pour GO : [...]
ATTENTE GO EXPLICITE.
```

### Avant une contrainte (CHECK / UNIQUE / FK)
1. Requête de vérification sur les données existantes, résultat brut collé :
   - CHECK : `SELECT DISTINCT <col> FROM <table>;`
   - UNIQUE : `SELECT <cols>, COUNT(*) FROM <table> GROUP BY <cols> HAVING COUNT(*) > 1;`
   - FK : `SELECT COUNT(*) FROM <child> c LEFT JOIN <parent> p ON c.fk = p.id WHERE c.fk IS NOT NULL AND p.id IS NULL;`
2. Chercher les autres tables qui portent la même sémantique (grep dans `server/db/schema/`).
3. Table de référence existante → FK plutôt que CHECK figé. Documenter le choix dans `decisions.md`.

### Actions irréversibles : GO explicite d'Audrey, une seule par tour
`db:migrate` · `db:push` · `db:seed` · tout `DROP` / `TRUNCATE` / `ALTER` / `DELETE` · déploiement
Render · création ou suppression de branche Neon · toute écriture sur la prod.
Pas d'enchaînement (migrer puis déployer, générer puis appliquer) : une action → vérification →
compte rendu → GO suivant. Avant une migration prod : sauvegarde (branche Neon) d'abord.
Après une mutation DB : récap « mutations appliquées / état vérifié par SELECT / prochain point ».

## Anti-invention
- Toute table, colonne, fonction, statut, route référencé doit venir d'une lecture montrable
  (fichier:ligne ou résultat de SELECT). Lire un fichier avant d'en parler.
- Pas vérifiable → écrire littéralement « Je ne sais pas, à vérifier ». Interdits : « il semble »,
  « probablement », « normalement », « ça devrait ».
- Toujours distinguer **fait vérifié** (avec preuve) et **hypothèse** (étiquetée comme telle).
- Décision produit (UX, métier, périmètre) → s'arrêter et demander à Audrey.

## Spec et mémoire — lire AVANT de modifier
- `docs/spec-v1.md` : référence fonctionnelle de la prod. Spec ≠ code → STOP, signaler, Audrey tranche.
  Ne jamais modifier la spec sans demande explicite.
- `.claude/memory/` : `decisions.md` (BDR-xxx), `blockers.md` (BLK-xxx), `learnings.md` (LRN-xxx),
  `architecture.md`, `stack.md`, `terminology.md` (FR ↔ EN), `environment.md`, `journal.md`,
  `tech-debt-v2-timezone.md` (à traiter avant d'ouvrir la France métropolitaine).
- Lecture obligatoire avant toute modif sur : migrations · auth · multi-tenant · workshop_type · schéma.

## graphify
Graphe du code dans `graphify-out/` (reconstruit au changement de branche).
Question sur le code → `graphify query "<question>"` d'abord. Relations → `graphify path "<A>" "<B>"`.
`GRAPH_REPORT.md` seulement pour une revue d'architecture large.

## Livraison (dans la réponse, dans cet ordre)
1. Sortie brute de `pnpm check` (pas de résumé).
2. Sortie brute de `pnpm build`.
3. Fichiers créés / modifiés (chemins exacts).
4. Décisions prises sans demander (ou « aucune »).
5. Une seule prochaine action, nommée (pas de roadmap).

Puis : commit sur la branche (`git add <fichiers>`, jamais `-A`), push, PR. Jamais de merge ni de
déploiement sans Audrey. Mettre à jour `decisions.md` / `journal.md` si une décision a été prise.
