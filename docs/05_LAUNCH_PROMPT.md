# Prompt pour Claude Code — Phase 1.5 (preuve sur un vrai Supabase)

La Phase 0 et la plus grande part des phases 1 à 3 **existent déjà** dans ce dépôt (voir `docs/04_ROADMAP.md`). À coller dans Claude Code, ouvert à la racine du dépôt. Remplacer les `<…>`.

---

Tu travailles sur **DevisPro V2**, un SaaS de devis BTP pour l'Afrique de l'Ouest, développé par STEP-X Technologies. Réponds-moi en français.

**Avant toute chose, lis dans cet ordre :** `CLAUDE.md`, `README.md`, `docs/02_ARCHITECTURE.md`, `docs/03_SECURITY_BASELINE.md`, `docs/04_ROADMAP.md`, `docs/07_TESTS.md`, `docs/08_DEPLOIEMENT.md`, `supabase/migrations/`. Le dossier `reference/` est le prototype : lecture seule.

**Mission : « Phase 1.5 — Preuve sur un vrai Supabase », rien de plus.**

1. Lance `npm install`, puis `npm run check` et `npm run build` : donne-moi le résultat réel avant de modifier quoi que ce soit.
2. Avec le projet Supabase dev (`<URL>`, clé anon dans `.env.local`), applique les migrations (`supabase db push`), puis rejoue `supabase/tests/security_regression.sql` et `admin_rpc.sql` sur ce projet. Tout écart avec le Postgres nu de `scripts/test-db.sh` est un résultat important : explique-le avant de corriger.
3. Génère les types (`npm run db:types`) et remplace les types écrits à la main de `packages/db` ; corrige les erreurs de typage qui apparaissent.
4. Écris les tests e2e connectés (inscription → entreprise → client → devis → impression ; limites de plan ; devis accepté verrouillé). Les utilisateurs de test sont créés avec `service_role` **uniquement dans la CI**, jamais dans le code des applications.
5. Teste l'enrôlement MFA et l'accès au back-office ; documente les écarts éventuels.
6. Ajoute Lighthouse CI (mobile, Slow 4G) avec les budgets de `docs/06_UX_PERFORMANCE.md`.

**Règles impératives**
- Ne modifie jamais une migration déjà déployée : nouvelle migration `000N_…sql` + test dans `supabase/tests/`.
- N'utilise jamais `service_role` dans du code qui atteint le navigateur.
- Ne désactive jamais RLS, ne contourne ni n'affaiblis un test : si un test de sécurité échoue, explique pourquoi et propose le correctif.
- Avant de dire « terminé », exécute réellement les tests et colle le résultat. Si tu n'as pas pu exécuter quelque chose, dis-le.
- Décision produit manquante (tarifs, paiement, rétention) : pose-moi la question au lieu de choisir.

Informations projet : Supabase dev = `<URL du projet dev>` ; domaine = `<domaine>` ; contact support = stepx.tec@gmail.com.
