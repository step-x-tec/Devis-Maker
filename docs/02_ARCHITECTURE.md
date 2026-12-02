# Architecture

## Stack réellement utilisée
| Couche | Choix | Pourquoi |
|---|---|---|
| Monorepo | npm workspaces, Node 22 | Simple, sans outil supplémentaire |
| App web | Next.js 15 (App Router) + React 19 + TypeScript 5.9 strict | Rendu serveur, streaming, typage |
| UI | Tailwind 4 + composants maison (`packages/ui`), lucide-react | Poids minimal, pas de police externe |
| Données | Supabase (Postgres + Auth + Realtime) via `@supabase/ssr` | RLS natif |
| Validation | Zod 4 (`packages/core/schemas.ts`) | Mêmes règles formulaire et logique |
| État serveur | TanStack Query 5 (`initialData` depuis les pages serveur, mises à jour optimistes) | Fluidité, cache |
| Tests | Vitest · Playwright · tests SQL (`supabase/tests`) | Voir `docs/07_TESTS.md` |
| CI | GitHub Actions : tests SQL, typecheck/lint/tests/build, gitleaks, `npm audit` | |

À ajouter plus tard (non présents) : `@react-pdf/renderer` (PDF serveur), Sentry, Storage, Edge Functions (webhook de paiement).

La sécurité repose sur la base (RLS, GRANT par colonne, RPC), pas sur le framework.

## Découpage
```
apps/
  web/     application clients — clé anon uniquement, aucune clé secrète
  admin/   back-office STEP-X — domaine séparé, noindex/no-store, middleware exigeant aal2,
           accès aux données par RPC (agrégats uniquement)
packages/
  core/    logique pure : totals.ts (BigInt, miroir du SQL), money, domain (types, pays, TVA indicative),
           errors (messages français), schemas (Zod) + tests
  db/      types de la base (écrits à la main ; `npm run db:types` pour les générer)
  ui/      primitives (Button, Input, Card, Skeleton…) et overlays (Dialog natif, toasts)
supabase/
  migrations/  0001 schéma · 0002 RPC admin  (jamais modifiées après déploiement)
  tests/       stubs Supabase, helpers, security_regression, admin_rpc
scripts/test-db.sh
```

### Application web (`apps/web/src`)
- `app/(auth)` : connexion, inscription, mot de passe oublié/réinitialisation, création d'entreprise.
- `app/(app)` : dashboard (blocs en streaming), clients, devis (liste, éditeur, impression), licence, support, réglages.
- `app/auth/callback` (échange du code, garde anti open redirect) et `auth/signout`.
- `middleware.ts` : rafraîchit la session via `getUser()` (jamais `getSession()` pour décider d'un accès).
- `lib/` : `supabase/{client,server}`, `session` (contexte serveur), `queries` (hooks TanStack), `actions`.
- `next.config.ts` : CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy.

### Back-office (`apps/admin/src`)
- `middleware.ts` : session + aal2 obligatoires, sinon redirection vers `/login` ou `/mfa`.
- `lib/admin.ts` → `requireAdmin()` : revérifie côté serveur via `am_i_platform_admin()`.
- Pages : dashboard (stats), entreprises (suspendre, accorder un plan avec motif), licences (génération, révocation, clair affiché une seule fois), support (inbox Realtime), audit.

## Modèle de données (`0001_core_schema.sql`)
`tenants` ← `memberships` → `auth.users` ; `clients`, `quotes` → `quote_items` ; `plans` ; `license_keys` (hachées SHA-256) ; `audit_log` (immuable, sans FK vers tenants pour survivre à leur suppression) ; `support_threads` → `support_messages` ; `platform_admins`.
- Toutes les tables métier portent `tenant_id` ; clés étrangères **composites** `(id, tenant_id)`.
- Le client génère les UUID (`INSERT (id, …)` accordé) : prérequis de l'interface optimiste et du hors-ligne.
- Devis `accepted` : champs de calcul (TVA, remise, devise, client) gelés par `private.compute_quote_totals` (`quote_locked`).

## Flux sensibles
- **Création d'entreprise** : RPC `create_tenant`.
- **Totaux et numéros de devis** : triggers ; le client ne peut pas écrire ces colonnes. `computeTotals` côté client est un affichage instantané, la base fait foi.
- **Licences** : génération/révocation par RPC admin (aal2) ; activation par `redeem_license` (propriétaire, anti-rejeu, anti-brute-force, audit).
- **Suspension / octroi de plan** : RPC admin, motif obligatoire, audit.
- **Paiement (à construire)** : webhook signé → Edge Function → `service_role` (secret serveur). Le navigateur ne décide jamais du plan.
- **IA (traduction des devis)** : route serveur Next.js `/api/translate`, identité de l'utilisateur (RLS), crédits réservés/remboursés en base (`ai_consume`/`ai_refund`), clé Groq serveur. Détails : `docs/10_TRADUCTION_IA.md`.
- **Duplication** : RPC `duplicate_quote` en `SECURITY INVOKER` (RLS, limites de plan et numérotation respectées).

## Environnements
| Env | Projet Supabase | Données | Déploiement |
|---|---|---|---|
| dev | `devispro-dev` | factices | local / branche |
| staging | `devispro-staging` | factices proches du réel | merge sur `main` |
| prod | `devispro-prod` | réelles | tag de version, après CI verte |

Les migrations passent dev → staging → prod. Aucune donnée de prod dans dev/staging. Détails : `docs/08_DEPLOIEMENT.md`.

## Hors ligne (phase ultérieure)
PWA + file d'écriture locale (IndexedDB) rejouée à la reconnexion ; UUID générés côté client déjà en place ; règle de résolution : « dernière modification gagne » sauf devis accepté (verrouillé).
