# Session Journal

Short entries per session, 3-5 lines max.

---

## 2026-05-20

Reprise du projet après pause. Audit complet : fondation architecture solide (schema Drizzle 9 tables, ServerContext, Better Auth, multi-tenant centre_id, soft delete partout). Aucune feature utilisateur implémentée — 3 espaces rôles = stubs vides. Memory files corrompues par contenu d'un autre projet (portfolio Lightbox) — nettoyées et réécrites. Deux blockers ouverts : migrations non générées (BLK-001) + login email+password au lieu de magic link (BLK-002).

## 2026-11-04 → 2026-11-09

Supervision super_admin (PR #31, empilée sur PR #30) : dashboard, réservations, journal activité + emails, dernière connexion, aperçu email avant envoi. Bug Resend corrigé (SDK v4 ne throw pas → `deliverEmail()`). Migration 0023 appliquée sur dev. Check prod lecture seule OK (prod à 0022, aucun conflit). Reste : backup Neon, merge #30 puis #31, migrate prod, deploy. Sentry pas fait.

## 2026-12-14

Audit santé du dépôt + mise à niveau prod (BDR-027) : Vitest + 24 tests (validations, garde server actions, garde seed), bug Zod email/espaces corrigé, code mort applyCenterScope retiré, CLAUDE.md réécrit (prod, garde-fous fusionnés). Prod vérifiée : pas d'erreur 5xx sur 30 j. Non vérifié : présence des comptes de démo (mot de passe connu) dans la base prod.
