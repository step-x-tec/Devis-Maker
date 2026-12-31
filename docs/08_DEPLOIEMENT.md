# Déploiement et exploitation

## Environnements
| Env | Supabase | Applications | Déclencheur |
|---|---|---|---|
| dev | `devispro-dev` | local (`npm run dev`, `npm run dev:admin`) | — |
| staging | `devispro-staging` | web + admin (sous-domaines `staging.` / `admin-staging.`) | merge sur `main` |
| prod | `devispro-prod` | web + admin (`app.` / `admin.` — **domaines séparés**) | tag de version après CI verte |

## Première mise en place (une seule fois par environnement)
1. Créer le projet Supabase. Dans **Authentication** : confirmation d'e-mail activée, MFA TOTP activé, longueur minimale du mot de passe 10, URL du site et URLs de redirection = vos vrais domaines (`/auth/callback`).
2. **SMTP personnalisé** (Authentication → SMTP) : le SMTP par défaut est limité et réservé aux tests ; les e-mails de confirmation n'arriveront pas de façon fiable en production sans cela.
3. Lier et appliquer le schéma : `supabase link --project-ref <ref>` puis `supabase db push`.
4. Rejouer les tests SQL sur `dev`/`staging` (`security_regression.sql`, `admin_rpc.sql`) via une base de test ou le SQL Editor.
5. Créer le premier admin : s'inscrire dans l'app admin, **activer le MFA** (page `/mfa`), puis dans le SQL Editor :
   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'stepx.tec@gmail.com';
   ```
   Créer au moins un **second** admin (évite le point unique de défaillance).
6. Variables d'environnement de chaque application (Vercel/Netlify) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (+ optionnel `NEXT_PUBLIC_GOOGLE_ENABLED`, `NEXT_PUBLIC_SUPPORT_WHATSAPP`). **Application web uniquement, côté serveur** : `GROQ_API_KEY` (et optionnellement `GROQ_MODELS`) — sans préfixe `NEXT_PUBLIC_`. Sans clé, la traduction répond « IA non configurée » et aucun crédit n'est consommé.
   Aucune clé `service_role` n'est nécessaire pour ces deux applications : tout passe par RLS et les RPC.
7. Domaines : `app.` (web) et `admin.` (admin) sont deux déploiements distincts.

## Déployer
> **DevisPro V2 n'est pas un site statique** : ce sont deux applications Next.js qui doivent être *construites* puis exécutées côté serveur. Les déposer en « glisser-déposer » (ZIP ou dossier) sur Netlify donne la page « Page not found », faute de `index.html`. Passer par un dépôt Git (GitHub) relié à l'hébergeur. Seul l'ancien **prototype HTML** (`reference/`, `DevisPro_Netlify_Deploy.zip`) se dépose en glisser-déposer.

**Cloudflare Workers (hébergement choisi par le fondateur, remplace Vercel)** — adaptateur `@opennextjs/cloudflare` ; chaque application a `open-next.config.ts` et `wrangler.jsonc` (Workers `edifaro` → `https://edifaro.stepx-tec.workers.dev` et `edifaro-admin`, `compatibility_flags: nodejs_compat`, placement « smart » pour rester près de Supabase eu-west-1) et un `public/_headers` (cache immuable de `/_next/static`, en-têtes de sécurité des fichiers statiques ; les pages reçoivent les leurs du middleware et de `next.config.ts`). Construit et essayé en local (`wrangler dev`) : CSP à nonce, en-têtes, redirection vers `/login`, route publique `/prix/…`, `/api/company-logo` sans session = 401. **Mise en ligne faite via l'API Cloudflare (Workers Builds relié au dépôt `step-x-tec/Edifaro`, branche `main`, un push = un déploiement des deux Workers)** ; les pages en ligne n'ont pas été ouvertes depuis l'environnement de construction : à vérifier à la main.
1. Tableau de bord Cloudflare → *Workers & Pages* → *Create* → *Import a repository* (GitHub `step-x-tec/Edifaro`), **deux fois**. *Root directory* `apps/web` puis `apps/admin` ; le nom du Worker doit être celui de `wrangler.jsonc` (`edifaro`, `edifaro-admin`). *Build command* `npx opennextjs-cloudflare build`, *Deploy command* `npx wrangler deploy`.
2. *Build variables* (lues au build, copiées dans le code du navigateur) : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, web : `NEXT_PUBLIC_GOOGLE_ENABLED`, `NEXT_PUBLIC_SUPPORT_WHATSAPP` ; `NODE_VERSION` = `22`.
3. *Variables and Secrets* du Worker web, en **Secrets** : `GROQ_API_KEY` (et `GROQ_MODELS` si utilisé). L'admin n'a besoin d'aucun secret.
4. Supabase → Authentication → URL Configuration : ajouter l'adresse du Worker web dans *Site URL* / *Redirect URLs* (`…/auth/callback`), et celle de l'admin pour le back-office ; sans cela, la connexion revient vers l'ancienne adresse.
5. Contrôler : `/login` s'affiche, connexion, un devis s'ouvre, « PDF / Imprimer », traduction, `/prix/<jeton>` sans compte ; admin : MFA. Ne couper Vercel qu'après ce contrôle.
Essai local : `npm run cf:preview -w @devispro/web` ; déploiement à la main : `npm run cf:deploy -w @devispro/web` (après `npx wrangler login`).

**Vercel (recommandé pour Next.js)** — *non testé depuis l'environnement de construction* : importer le dépôt, créer deux projets ; *Root Directory* `apps/web` (puis `apps/admin`), laisser la détection automatique de Next.js, cocher « Include source files outside of the Root Directory » (les paquets `packages/*` sont à la racine), saisir les variables d'environnement.

**Netlify** — *non testé* : « Add new site → Import from Git » ; *Base directory* `apps/web` (puis `apps/admin` pour un second site) ; le moteur Next.js de Netlify est détecté automatiquement ; mêmes variables d'environnement. Si le build échoue, regarder d'abord le journal : variable manquante, ou build refusé par le garde-fou de clés (voir `12_SECURITE_CLES_ET_DONNEES.md`).

Dans les deux cas, **définir les variables avant le premier déploiement** : sans `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY`, l'application répond « Configuration serveur invalide ».
- **Web** : racine du projet = `apps/web`, build `npm run build -w @devispro/web` (installation à la racine du monorepo).
- **Admin** : idem avec `apps/admin`.
- **Base** : `supabase db push` depuis la CI après validation sur staging. Une migration déployée n'est jamais éditée : on en crée une nouvelle.

## Sauvegardes et restauration
- Activer les sauvegardes quotidiennes de votre offre Supabase (vérifier la durée de rétention et si la restauration à un instant donné est incluse dans votre offre).
- **Répéter une restauration** sur staging avant le lancement, puis chaque trimestre. Une sauvegarde jamais restaurée n'est pas une sauvegarde.
- Les utilisateurs disposent en plus d'un export JSON de leurs données (Réglages → Mes données).

## Exploitation courante
| Besoin | Où |
|---|---|
| Générer / révoquer des licences | Admin → Licences |
| Suspendre une entreprise (impayé, abus) | Admin → Entreprises → Suspendre (consultation seule pour l'utilisateur) |
| Geste commercial / correction de plan | Admin → Entreprises → Plan (motif obligatoire, tracé) |
| Répondre à un utilisateur | Admin → Support |
| Savoir qui a fait quoi | Admin → Audit |

## Incident de sécurité (squelette)
1. Isoler : suspendre l'entreprise concernée ; révoquer les clés de licence suspectes ; révoquer les sessions (Supabase → Authentication → Users).
2. Faire tourner les clés si elles ont pu fuiter (jamais de `service_role` côté client : si elle l'a été, la régénérer immédiatement).
3. Consulter l'audit, corriger, ajouter un test SQL de non-régression.
4. Informer les personnes concernées si des données personnelles sont touchées ; rédiger un post-mortem.
