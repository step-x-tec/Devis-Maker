# CLAUDE.md — DevisPro V2

SaaS de devis BTP (Afrique de l'Ouest), STEP-X Technologies. **Langue des échanges et de l'interface : français.** Code et commentaires techniques : anglais ou français, mais cohérent dans un même fichier.

## Commandes (depuis la racine, Node 22)
- Installer : `npm install`
- Dev : `npm run dev` (web) · `npm run dev:admin` (back-office)
- Qualité : `npm run typecheck` · `npm run lint` · `npm test` (Vitest, `packages/core`)
- Base : `npm run test:db` (= `bash scripts/test-db.sh`, Postgres 15+ via `PGHOST`/`PGUSER`)
- Tout d'un coup : `npm run check` (sécurité + architecture + types + lint + tests + SQL)
- Build : `npm run build` (web puis admin)
- E2E : `npm run build` puis `npm run e2e -w @devispro/web` / `-w @devispro/admin` (Chromium requis ; `PW_CHROMIUM_PATH` pour un binaire personnalisé)
- Appliquer les migrations : `supabase db push` (jamais de SQL collé à la main)
- Types de la base : `npm run db:types` (remplace les types écrits à la main de `packages/db`)

## Structure
`apps/web` (clients) · `apps/admin` (back-office, domaine séparé) · `packages/core` (logique pure, totaux, Zod, erreurs) · `packages/db` (types) · `packages/ui` (composants) · `supabase/{migrations,tests}` · `docs/` · `reference/` (prototype, lecture seule).
Les appels aux données passent par `apps/web/src/lib/{queries,actions,session}.ts`. Éditeur de devis : `components/quotes/quote-editor.tsx` (orchestration) + `components/quotes/editor/*` (affichage, file d'écriture `use-write-queue`) ; opérations sur les lignes pures dans `packages/core/src/quote-lines.ts`. Garde-fous de sécurité purs dans `packages/core/src/security/`. Sous-détail de prix : `packages/core/src/pricing.ts` ; modèles de devis : uniquement ceux de l'utilisateur (`quote_templates`, `components/templates/*` : création depuis un devis ou vide, éditeur) — aucun modèle livré avec l'application, aucun prix inventé. Suivi de chantier : calculs purs dans `packages/core/src/project.ts`, données via `apps/web/src/lib/project-queries.ts`, écrans `components/projects/*` ; `item_progress` n'est jamais créée par le client (trigger de démarrage) ; avancement personnalisable (migration 0012) : étapes par ligne (`progress_steps`, 30 max/ligne — le % de la ligne en découle, calculé par `private.progress_steps_sync` et refusé en direct avec `pct_from_steps` ; `stepsPct` de `packages/core/src/progress.ts` doit rester identique), phases (`project_phases`, suppression = lignes « sans phase »), `projects.quick_pcts` (1 à 8 boutons de %, `invalid_quick_pcts`), notes/dates/quantités achetées et utilisées sur `item_progress`, données `lib/progress-queries.ts`, écrans `components/projects/{progress-panel,progress-line,line-steps,line-details,phases-dialog,quick-pcts-dialog}.tsx` ; listes potentiellement longues lues par tranches avec `lib/paginate.ts` (PostgREST plafonne à 1000 lignes sans erreur). Impression/PDF : modèle pur `packages/core/src/print/` (`buildPrintDoc`, montant en lettres, 5 modèles), rendu `components/print/*` (un fichier par modèle + `shared.tsx`), page `devis/[id]/print`, réglages `reglages/impression` ; identité visuelle dans `company_profiles` (migration 0008, écriture owner/admin, logo = data-URL PNG/JPEG/WebP validée, jamais SVG). Facturation : tranches d'échéancier d'un devis ACCEPTÉ (`invoices`, migration 0010 : planned → issued → void, numéro `FAC-AAAA-NNNN` attribué à l'émission, facture émise figée) et encaissements manuels (`payments` : espèces, Mobile Money, virement, chèque) ; totaux/numéros/encaissé écrits par les seuls triggers (`private.invoices_guard`, `payments_sync`) ; `previewInvoice` (`packages/core/src/billing.ts`) doit rester identique à `private.invoices_guard` (mêmes cas dans `supabase/tests/invoices.sql` et `billing.test.ts`) ; écrans `components/billing/*`, données `lib/billing-queries.ts` (pas d'optimisme sur les montants : la base calcule), pages `devis/[id]/facturation`, `factures`, impression `factures/[id]/print` (`buildInvoiceDoc`). Accueil : `app/(app)/dashboard/page.tsx` lit les données (à encaisser, devis en attente, chantiers en cours), `components/dashboard/dashboard-view.tsx` ne fait que l'affichage ; navigation groupée dans `components/nav-items.ts` (`group`). Listes et choix : jamais de `<select>`/`<datalist>` du navigateur — `Select` (même écriture que `<select>`, recherche dès 8 choix, feuille sur mobile) et `SuggestInput` de `packages/ui` ; une liste longue s'affiche par tranches (`lib/use-progressive-list.ts` + `components/list-more.tsx`), se filtre avec `makeMatcher` (`packages/core/src/search.ts`, sans accents) et se lit par `fetchAll` ; les données de départ du serveur passent par `seed()` (`lib/paginate.ts`, relecture complète si 1000 lignes atteintes) ; avancement des chantiers en liste : `loadProjectsProgress` (`lib/projects-progress.ts`, même calcul que la fiche via `projectsProgress`). Main d'œuvre isolée des articles : `quote_items.kind`/`pct` (migration 0009), `computeLineAmounts`.

## Thème, identité visuelle, hors connexion
- Thème : cookie `dp_theme` (`light`/`dark`, absent = auto) lu par `app/layout.tsx` → `data-theme` sur `<html>` ; `dark:` est une variante personnalisée (`app/globals.css`) ; jetons dans `packages/ui/src/styles.css`. Jamais de script inline (CSP à nonce). Palette « chantier » : sable/anthracite + orange `brand-600` (#cf4a0a, blanc dessus ≥ 4,5:1) ; l'échelle `slate-*` est volontairement redéfinie en gris chauds. Rayons et ombres réduits via les jetons (`--radius-*`, `--shadow-*`) : ne pas réintroduire `rounded-full` sur les puces/étiquettes.
- Hors connexion : `public/sw.js` (cache des fichiers `/_next/static`, copie des pages visitées, repli `offline.html`, effacement total sur `POST /auth/signout`) ; CSP `worker-src 'self'` ; `components/offline/*` (restauration/sauvegarde du cache TanStack Query dans IndexedDB `dp-offline`, propriétaire = userId, préparation des écrans principaux + 8 devis récents toutes les 6 h hors mode économie de données). Toute nouvelle page à rendre disponible hors ligne : l'ajouter à `MAIN_PAGES`. Changer `sw.js` = incrémenter `V`.
- Écritures hors connexion : toute écriture simple (insert/update/delete d'une table) passe par `writeOrThrow`/`dbWrite` (`lib/outbox.ts`, règles pures et testées dans `packages/core/src/outbox.ts`) : envoi direct en ligne, sinon rangée dans IndexedDB et rejouée dans l'ordre (rejeu d'une insertion déjà passée = succès ; refus franc du serveur = « refusée », jamais rejouée à l'aveugle, l'utilisateur la voit et décide). Insertions : toujours un `id` généré côté client. Tant que la boîte n'est pas vide, `onlineManager` est « hors ligne » (aucune relecture n'écrase l'écran) ; `mutations.networkMode = 'always'`. Éditeur de devis : copie locale `snap:<id>` (`use-quote-snapshot`) reprise au rechargement. Hors périmètre volontaire : création/duplication de devis (numéro attribué par le serveur), factures et encaissements (montants et numéros calculés par la base), RPC.

## Actions irréversibles (migration 0011)
- Toute suppression ou action définitive passe par `components/confirm-dialog.tsx` (`ConfirmDialog` de `packages/ui`) : titre en question, conséquences concrètes, bouton avec le verbe exact, focus sur « Annuler », jamais de `window.confirm`. `tone="danger"` = irréversible, `tone="warning"` = à bien lire.
- **Mot à taper** (`typed`, mots dans `CONFIRM_WORDS`, comparaison `matchesTyped` sans casse ni accents) pour les actions les plus lourdes : supprimer un chantier qui contient des données (dépenses ou avancement), annuler une facture émise (`ANNULER`), révoquer une clé de licence (`RÉVOQUER`, back-office). Les autres suppressions : confirmation simple.
- Supprimer un **encaissement** ou un **chantier** : propriétaire et admin seulement, entreprise non suspendue — appliqué par les policies `payments_delete` / `projects_delete` (la base est l'autorité) ; l'interface masque le bouton via `useTenant().canDelete` (`canDeleteSensitive`, `packages/core/src/confirm.ts`).
- Les suppressions directes (chantier, dépense, article, taux, modèle, terme du glossaire, encaissement, facture) sont tracées dans `audit_log` (identifiants seulement). Dans un `WHEN` de trigger, `pg_trigger_depth() = 0` = suppression directe, `> 0` = cascade (pas de bruit d'audit) ; dans le corps de la fonction, c'est `= 1`.
- Nouveau bouton de suppression : `ConfirmDialog` + test dans `supabase/tests/destructive_guards.sql` si les droits ou l'audit changent.

## Règles de sécurité (voir docs/03_SECURITY_BASELINE.md)
- RLS activé partout ; `GRANT` colonne par colonne ; aucun droit à `anon` sauf lecture de `plans`.
- Le plan, les montants, les numéros, les rôles, les clés de licence ne sont **jamais** écrits par le client.
- `SECURITY DEFINER` ⇒ `set search_path = ''` et noms qualifiés. Le test CI le vérifie.
- `service_role` et clés IA : secrets serveur uniquement. Jamais dans `NEXT_PUBLIC_*`, jamais dans Git. Les deux applications actuelles n'ont pas besoin de `service_role`.
- IA : **seule** la route serveur `apps/web/src/app/api/translate` appelle Groq (`GROQ_API_KEY`, `GROQ_MODELS`), avec l'identité de l'utilisateur (RLS). Crédit réservé avant l'appel (`ai_consume`), remboursé en cas d'échec (`ai_refund`). Ne jamais envoyer à l'IA de données de contact du client ni de montants.
- Noms de modèles Groq : ne jamais en coder un seul en dur ; vérifier https://console.groq.com/docs/deprecations (voir `docs/10_TRADUCTION_IA.md`).
- Garde-fous automatiques : `npm run check:security` (secrets, `service_role`, `NEXT_PUBLIC_*` en liste blanche, imports serveur) et `npm run check:architecture` (couches, taille des fichiers) ; `npm run check:bundle` après un build. Ne jamais les contourner : corriger la cause.
- Clé `anon` seule dans `NEXT_PUBLIC_*` : le build échoue sinon (`packages/core/src/security`). La CSP à nonce est posée par `middleware.ts` (jamais de `'unsafe-inline'` pour les scripts).
- Toute nouvelle RPC/colonne modifiable/table : mettre à jour `supabase/tests/security_baseline.sql` VOLONTAIREMENT (liste figée) et accorder les droits explicitement (depuis `0004`, aucune fonction n'est exécutable par défaut).
- Admin plateforme ⇒ MFA `aal2` exigé **dans la base** (et par le middleware de `apps/admin`).
- Ne jamais éditer une migration déjà déployée : en créer une nouvelle (`000N_…sql`).
- Tout changement de droits, de policy ou de trigger s'accompagne d'un test dans `supabase/tests/`.
- `computeTotals` (`packages/core/src/totals.ts`) et `private.compute_quote_totals` (SQL) doivent rester identiques ; modifier l'un = modifier l'autre et leurs tests.
- Redirections après connexion : toujours via le garde anti « open redirect » de `/auth/callback`.

## Façon de travailler
- Petites étapes vérifiables ; exécuter les tests avant d'annoncer qu'une tâche est finie.
- Ne jamais affaiblir un test pour le faire passer.
- Si quelque chose n'a pas pu être exécuté ou vérifié, le dire explicitement.
- Questions produit non tranchées (tarifs, paiement, rétention) : demander, ne pas deviner.
- Pas d'estimation de durée dans les plans ; décrire des phases et leurs critères de sortie.
- Fluidité : respecter les budgets de `docs/06_UX_PERFORMANCE.md` (≤ 250 Ko de JS par page, pas de police externe, interface optimiste, squelettes `loading.tsx`).

## Pièges déjà rencontrés
- PostgREST tronque en silence à 1000 lignes : toute liste qui alimente un total (dépenses, lignes) passe par `fetchAll` (`lib/paginate.ts`). Un `UPDATE`/`DELETE` refusé par la RLS ne renvoie aucune erreur : vérifier qu'une ligne a changé (`.select('id')`).
- Trigger d'inscription trop ambitieux ⇒ « Database error saving new user » : garder `handle_new_user` minimal (la création d'entreprise passe par la RPC `create_tenant`).
- Templates PDF en concaténation de chaînes ⇒ variables non définies : utiliser des composants.
- SQL collé dans l'éditeur ⇒ erreurs d'ordre : migrations versionnées uniquement.
- `ALTER PUBLICATION … ADD TABLE` échoue si déjà ajouté : toujours dans un bloc `DO … EXCEPTION`.
- Tester l'admin depuis `file://` provoque « Failed to fetch » : toujours servir via http(s).
- Écritures en cascade : les triggers de verrouillage utilisent `pg_trigger_depth() = 1` pour ne pas bloquer les suppressions en cascade.
- Groq retire des modèles (`llama-3.3-70b-versatile` arrêté 16/08/2026) : liste de repli `DEFAULT_GROQ_MODELS` dans `packages/core/src/ai/groq.ts`, `max_completion_tokens` (pas `max_tokens`) pour gpt-oss.
- Une traduction n'est jamais envoyée sans relecture : `quote_translations.reviewed` + empreinte `source_hash` pour détecter un devis modifié depuis.
- Pas d'`upsert` sur les tables dont `tenant_id` n'est pas modifiable : lire puis `update`/`insert`.
- Dépendances : un `overrides` npm (postcss) corrige une alerte de Next ; après modification, supprimer `package-lock.json` et `node_modules` puis réinstaller.
