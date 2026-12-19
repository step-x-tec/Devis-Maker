# Édifaro (anciennement DevisPro) — V2

SaaS de devis BTP pour l'Afrique de l'Ouest — STEP-X Technologies.
Projet complet (monorepo) : application clients, back-office séparé, base Supabase sécurisée, tests et documentation.

Le prototype `DevisPro_Ultimate_v11.html` reste une **référence fonctionnelle** (dossier `reference/`) : on a repris les idées, pas le code.

## Ce que contient le projet

| Chemin | Rôle |
|---|---|
| `apps/web` | Application clients (Next.js 15, React 19) : connexion, entreprise, clients, devis avec enregistrement automatique, **bibliothèque d'articles**, **duplication**, **traduction IA en anglais** (route serveur `/api/translate`), licence, support, réglages |
| `apps/admin` | Back-office STEP-X (domaine séparé, MFA obligatoire) : entreprises, licences, support, audit |
| `packages/core` | Logique métier pure et testée : totaux exacts (miroir du SQL), schémas Zod, erreurs en français, **pipeline de traduction + glossaire BTP + client Groq** |
| `packages/db` | Types de la base |
| `packages/ui` | Composants partagés (boutons, champs, dialogues, toasts, squelettes) |
| `supabase/migrations` | `0001` schéma sécurisé · `0002` RPC d'administration · `0003` bibliothèque, glossaire, traductions, crédits IA, `duplicate_quote` · `0004` durcissement des droits |
| `supabase/tests` | Tests de sécurité SQL (suite principale + RPC admin + catalogue/traduction/IA) et simulations Supabase |
| `docs/` | 00 produit · 01 audit du prototype · 02 architecture · 03 sécurité · 04 feuille de route · 05 prompt de la phase suivante · 06 fluidité · 07 tests · 08 déploiement · 09 références · 10 traduction IA et Groq · 11 améliorations · 12 sécurité des clés et des données |
| `.github/workflows/ci.yml` | CI : tests SQL, contrôles de sécurité et d'architecture, typecheck/lint/tests/build, analyse du code navigateur, scan de secrets, audit des dépendances |
| `scripts/` | `test-db.sh`, `check-security.mjs`, `check-architecture.mjs` |
| `SECURITY.md` | Signaler une faille ; que faire si une clé fuite |
| `CLAUDE.md` | Règles de travail pour Claude Code dans ce dépôt |
| `reference/` | Prototype v11 + SQL + admin (lecture seule) |

## Démarrage local

```bash
nvm use                       # Node 22
npm install
cp .env.example apps/web/.env.local     # puis renseigner URL + clé anon du projet Supabase dev
cp .env.example apps/admin/.env.local
npm run dev                   # http://localhost:3000
npm run dev:admin             # http://localhost:3001 (selon le port libre)
```

## Mise en place Supabase — dans cet ordre

1. **Trois projets Supabase distincts** : `devispro-dev`, `devispro-staging`, `devispro-prod`. Ne jamais réutiliser l'ancien projet du prototype ((l'identifiant est volontairement absent de ce dépôt public)).
2. Activer dans chacun : confirmation d'e-mail, MFA TOTP, mot de passe ≥ 10 caractères, SMTP personnalisé.
3. `supabase link --project-ref <ref>` puis `supabase db push` (jamais de SQL collé à la main).
4. Rejouer les tests SQL sur `dev` (voir `docs/07_TESTS.md`).
5. Créer le premier admin (après inscription + activation du MFA sur l'app admin) :
   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'stepx.tec@gmail.com';
   ```
6. Secrets : la clé `service_role` n'est **pas** utilisée par ces applications. Elle ne servira qu'au futur webhook de paiement et à la CI, jamais dans `NEXT_PUBLIC_*` ni dans Git.
7. Traduction IA : définir `GROQ_API_KEY` (serveur uniquement) sur l'hébergeur de `apps/web` ; `GROQ_MODELS` est optionnel. Voir `docs/10_TRADUCTION_IA.md`.

Détails complets : `docs/08_DEPLOIEMENT.md`.

## Vérifications

```bash
npm run check          # typecheck + lint + tests unitaires + tests SQL
npm run build          # build de production des deux applications
npm run e2e -w @devispro/web     # tests navigateur (après build)
npm run e2e -w @devispro/admin
```

## Ce qui a été vérifié — et ce qui ne l'a pas été

Vérifié dans l'environnement de construction :
- ✅ Tests SQL sur un vrai PostgreSQL 18 : suite de sécurité (isolation entre entreprises, escalade de droits, limites de plan, licences, audit immuable, support, gel des devis acceptés) et suite des RPC admin — tous passés.
- ✅ Test de mutation : des failles réintroduites volontairement sont bien détectées.
- ✅ Tests SQL : 3 suites (sécurité, RPC admin, catalogue/traduction/IA), 147 contrôles passés ; mutations volontaires détectées pour les nouvelles tables et fonctions.
- ✅ TypeScript strict, lint, 72 tests unitaires (totaux, glossaire/pipeline de traduction, client Groq avec faux `fetch`), build de production des deux applications.
- ✅ Tests navigateur de fumée : 11 (web, dont `/api/translate` sans session → 401 JSON) + 7 (admin), dont en-têtes de sécurité, anti « open redirect », mobile sans défilement horizontal.
- ✅ `npm audit` : 0 vulnérabilité.

**Non vérifié — à faire sur un projet Supabase `dev` :**
- ⚠️ **Aucun appel réel à l'API Groq n'a été fait** (pas de clé dans l'environnement de construction) : premier essai à faire avec une vraie clé et un devis de test, puis relecture humaine de la traduction (`docs/10_TRADUCTION_IA.md`).
- ⚠️ Les crédits IA par plan (0 / 5 / 50 / illimité) sont des hypothèses commerciales à confirmer.
- ⚠️ Aucun test contre un vrai projet Supabase : les tests SQL tournent sur un Postgres nu avec des simulations de `auth.uid()`/`auth.jwt()`.
- ⚠️ Parcours connectés complets (inscription → entreprise → client → devis → impression), enrôlement MFA, Realtime : à tester à la main la première fois, puis à automatiser (`docs/07_TESTS.md`).
- ⚠️ Les types `packages/db` sont écrits à la main : les régénérer avec `npm run db:types`.
- ⚠️ Les taux de TVA par pays sont indicatifs ; les tarifs et limites des plans sont des hypothèses commerciales à confirmer.
- ⚠️ La CSP garde `'unsafe-inline'` pour les scripts (compromis documenté ; CSP à nonce en feuille de route).
- ⚠️ Icônes PWA absentes ; pas encore de hors-ligne, de PDF serveur, de paiement, de Storage.
- ⚠️ Performance mesurée au build uniquement, pas sur appareil réel.
