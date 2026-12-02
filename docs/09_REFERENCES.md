# Références

Pages officielles à consulter avant de modifier la partie concernée. (Les adresses peuvent évoluer : en cas de lien mort, chercher le titre sur le site de l'éditeur.)

## Base de données et sécurité
- PostgreSQL — Row Security Policies : https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- Supabase — Row Level Security : https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase — Authentification multifacteur (TOTP) : https://supabase.com/docs/guides/auth/auth-mfa
- Supabase — Auth côté serveur avec Next.js (`@supabase/ssr`) : https://supabase.com/docs/guides/auth/server-side/nextjs
- Supabase — Realtime « Postgres Changes » : https://supabase.com/docs/guides/realtime/postgres-changes
- Supabase — Développement local et migrations : https://supabase.com/docs/guides/local-development
- Supabase — Advisors (alertes de sécurité et de performance) : https://supabase.com/docs/guides/database/database-linter
- OWASP ASVS (exigences de vérification applicative) : https://owasp.org/www-project-application-security-verification-standard/
- OWASP Cheat Sheet Series : https://cheatsheetseries.owasp.org/

## Application
- Next.js (App Router) : https://nextjs.org/docs/app
- Next.js — Content Security Policy (nonce) : https://nextjs.org/docs/app/guides/content-security-policy
- TanStack Query — mises à jour optimistes : https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates
- Tailwind CSS : https://tailwindcss.com/docs
- Zod : https://zod.dev
- Playwright : https://playwright.dev/docs/intro
- Vitest : https://vitest.dev/guide/

## IA (Groq) — à revérifier avant chaque évolution
- Modèles disponibles : https://console.groq.com/docs/models
- Modèles retirés / remplacements : https://console.groq.com/docs/deprecations
- Sorties structurées (JSON Schema strict) : https://console.groq.com/docs/structured-outputs
- Raisonnement (`reasoning_effort`, `include_reasoning`) : https://console.groq.com/docs/reasoning
- Limites de débit : https://console.groq.com/docs/rate-limits
- Clés API : https://console.groq.com/keys

## Performance et accessibilité
- Core Web Vitals : https://web.dev/articles/vitals
- WCAG 2.2 (synthèse) : https://www.w3.org/WAI/standards-guidelines/wcag/

## Décisions d'architecture (pourquoi)
| Décision | Raison | Où |
|---|---|---|
| L'appartenance à une entreprise vit dans `memberships` | Une colonne éditable par l'utilisateur ne peut pas servir de frontière de sécurité (faille C2 du prototype) | `0001_core_schema.sql` |
| Colonnes sensibles hors `GRANT` | Même une policy RLS trop large ne permet pas d'écrire `plan_code`, `total`, `number`… | `0001` (section GRANT) |
| Totaux calculés par trigger **et** affichés par `computeTotals` | La base est l'autorité ; l'interface reste instantanée | `0001` + `packages/core/src/totals.ts` |
| FK composites `(id, tenant_id)` | Impossible de rattacher une ligne à l'objet d'une autre entreprise | `0001` |
| Admin = application séparée + MFA vérifié dans la base | Surface d'attaque distincte ; l'interface n'est jamais la seule barrière | `apps/admin`, `private.is_platform_admin()` |
| Le back-office ne lit que des agrégats | Minimisation des données clients | `0002_admin_helpers.sql` |
| Clés de licence hachées (SHA-256, 80 bits d'entropie) | Une fuite de base ne livre pas de clés utilisables | `0001` |
| Pas de `service_role` dans les applications | Rien à voler côté navigateur ; l'application n'a que des droits d'utilisateur | `docs/03_SECURITY_BASELINE.md` |
| Polices système, pas de bibliothèque de formulaires | Poids minimal et rendu immédiat | `docs/06_UX_PERFORMANCE.md` |
| Traduction par route serveur, pas par le navigateur ni une Edge Function | La clé Groq reste secrète ; même identité/RLS que le reste ; logique pure testable dans `packages/core` | `apps/web/src/app/api/translate`, `docs/10_TRADUCTION_IA.md` |
| Crédit réservé avant l'appel, remboursé si échec | Pas de dépassement de quota en cas de requêtes simultanées ; l'utilisateur ne paie pas un échec | `0003` (`ai_consume`, `ai_refund`) |
| Traductions dans `quote_translations`, pas dans les lignes | Un devis accepté (verrouillé) reste traduisible ; les montants ne peuvent pas être altérés par la traduction | `0003` |
| `duplicate_quote` en `SECURITY INVOKER` | La duplication ne peut pas contourner la RLS, les limites de plan ni la numérotation | `0003` |
