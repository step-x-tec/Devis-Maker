# Sécurité des clés et des données — ce qui est en place, ce qui reste à votre charge

> « Parfaitement sécurisé » n'existe pas : ce document dit précisément **ce qui est protégé, comment c'est vérifié automatiquement, et ce qui dépend de vos réglages** chez Supabase, Groq et l'hébergeur.

## 1. Les clés : qui peut voir quoi

| Clé | Où elle vit | Visible du navigateur ? | Pouvoir |
|---|---|---|---|
| Supabase **anon** / *publishable* | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Oui, **par conception** | Aucun par elle-même : tout passe par les règles RLS de la base |
| Supabase **service_role** / *secret* | **Nulle part dans ce projet** | **Jamais** | Contourne toute la sécurité de la base |
| **Groq** | `GROQ_API_KEY`, serveur de l'application web uniquement | Jamais | Consomme votre quota Groq |
| Mot de passe de la base | Tableau de bord Supabase seulement | Jamais | Accès total |

Les deux applications n'ont **pas besoin** de la clé `service_role` : elles agissent toujours avec l'identité de l'utilisateur connecté, donc avec ses droits.

### Garde-fous automatiques (vérifiés à chaque build / CI)
1. **Build refusé** si une variable `NEXT_PUBLIC_*` contient une clé privilégiée (JWT de rôle `service_role`, `sb_secret_…`, clé Groq, etc.) ou porte un nom suspect (`…SECRET`, `…TOKEN`, `…SERVICE…`). Ce contrôle protège du cas classique : coller la mauvaise clé dans la variable publique, qui serait alors copiée dans le code envoyé à tous les visiteurs. (`apps/*/next.config.ts` → `packages/core/src/security`)
2. **Au démarrage et dans le navigateur**, l'application refuse de fonctionner avec une clé privilégiée ou une URL non HTTPS (`getSupabaseEnv`).
3. **`npm run check:security`** (local + CI, avec historique Git complet via Gitleaks) : cherche des secrets dans les fichiers, interdit `service_role` dans le code des applications, limite les variables publiques à une liste blanche, impose que `GROQ_API_KEY` ne soit lue que dans `server-env.ts`, interdit le HTML brut/`eval`, et empêche un composant client d'importer un module serveur. Un fichier `.env` suivi par Git fait échouer le contrôle.
4. **`npm run check:bundle`** (CI, après le build) : analyse le code **réellement envoyé au navigateur** et échoue si une clé ou un nom de variable serveur s'y trouve.
5. `.gitignore` exclut tous les `.env*` sauf `.env.example`.

Chacun de ces contrôles a été **testé en y plantant volontairement la faute** (clé Groq, JWT service_role, variable publique suspecte, import serveur dans un composant client…) : tous les cas sont détectés.

### Si une clé fuite
Voir `SECURITY.md` : révoquer chez le fournisseur **d'abord**, redéployer, consulter les journaux. Supprimer le fichier du dépôt ne suffit pas (l'historique Git la conserve).

## 2. La base de données (Supabase / PostgreSQL)
- **RLS activé sur toutes les tables** ; aucun droit à `anon` sauf la lecture du catalogue des plans.
- Droits `GRANT` **colonne par colonne** : le plan, l'expiration, la suspension, les montants, les numéros, les rôles et les clés de licence ne sont jamais modifiables par un client (la base les calcule ou les protège).
- Fonctions `SECURITY DEFINER` : `search_path` vide, noms qualifiés, vérifié par test.
- **Migration `0004`** : plus aucune fonction n'est exécutable « par défaut » ; une fonction créée demain sans autorisation explicite est inutilisable par les clients.
- **`supabase/tests/security_baseline.sql` fige les listes exactes** : fonctions appelables par un utilisateur connecté, tables, droits de table, **colonnes modifiables**, policies. Tout ajout accidentel (une RPC ouverte, une colonne rendue modifiable, une vue, une policy ouverte à `anon`) fait échouer les tests ; il faut alors le valider volontairement. 8 fautes de ce type ont été réintroduites à dessein : toutes détectées.
- Isolation entre entreprises, quotas, verrouillage d'un devis accepté, journal d'audit non modifiable : tests dans `security_regression.sql`, `admin_rpc.sql`, `catalog_translation_ai.sql`.
- Back-office : MFA (`aal2`) exigé **dans la base** et dans le middleware.

## 3. L'application
- **CSP à nonce** : un script injecté (faille XSS) n'est pas exécuté ; seuls les scripts de l'application, marqués d'un nonce différent à chaque requête, le sont. Vérifié en vrai navigateur (les pages s'hydratent sans violation de CSP).
- En-têtes : `frame-ancestors 'none'` (anti-clickjacking), HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` / `Resource-Policy` `same-origin`.
- Cookies de session : `Secure` en production, `SameSite=Lax`. (Pas `HttpOnly` : le client Supabase du navigateur doit pouvoir les lire — compromis inhérent à cette architecture, atténué par la CSP.)
- Redirections après connexion : chemins internes uniquement (refuse `//hôte`, `/\hôte`, schémas, caractères de contrôle).
- Route d'IA : contrôle d'origine (CSRF), taille du corps bornée, authentification, quota + plafond journalier, erreurs sans détail technique ni contenu des devis dans les journaux.
- Aucune donnée du client final (nom, e-mail, téléphone, adresse) ni aucun montant n'est envoyé à Groq.

## 4. Réglages à faire VOUS-MÊME (non réalisables par le code)
À cocher dans les tableaux de bord ; les intitulés exacts peuvent évoluer, vérifiez dans la documentation du fournisseur.

**Supabase — Authentication**
- [ ] *URL Configuration* : **Site URL** = votre domaine de production ; **Redirect URLs** = uniquement vos adresses `…/auth/callback` exactes (pas de joker `*`).
- [ ] Confirmation d'e-mail activée ; mot de passe ≥ 10 caractères.
- [ ] **Protection contre les robots (CAPTCHA)** sur l'inscription/connexion (Turnstile ou hCaptcha).
- [ ] Protection contre les mots de passe divulgués (selon votre formule).
- [ ] Rotation des jetons de rafraîchissement activée ; durée de vie du JWT ≤ 1 h.
- [ ] MFA activé pour les comptes administrateurs (obligatoire pour `apps/admin`).
- [ ] Désactiver les fournisseurs de connexion inutilisés ; pas de connexion anonyme.

**Supabase — Base et projet**
- [ ] Lancer **Advisors → Security** (linter de sécurité) après chaque migration : zéro alerte « RLS désactivé » / « fonction sans search_path ».
- [ ] **Sauvegardes** : vérifier qu'elles sont actives ; envisager la restauration à un instant donné (PITR) dès que vous avez de vrais clients, et **tester une restauration**.
- [ ] Forcer SSL sur les connexions entrantes ; restreindre l'accès réseau à la base si possible.
- [ ] Deux projets séparés : **développement** et **production**, avec des clés différentes.
- [ ] Rôles de l'équipe : le moins de personnes possible avec accès « Owner/Admin » ; double authentification sur leurs comptes Supabase, GitHub, hébergeur, Groq.

**Hébergeur (Vercel/Netlify)**
- [ ] Variables d'environnement saisies dans l'interface (jamais dans le dépôt) ; `GROQ_API_KEY` limitée à l'application web.
- [ ] HTTPS forcé, domaine à vous, 2FA sur le compte.

**GitHub**
- [ ] Dépôt **privé**, protection de la branche `main` (CI obligatoire), *Secret scanning* + *Push protection* activés, Dependabot (config fournie).
- [ ] À faire : **épingler les actions GitHub sur un SHA de commit** (je n'ai pas pu les résoudre sans accès à GitHub ; Dependabot les tient à jour en attendant).

**Groq**
- [ ] Définir une limite de dépense / d'usage dans la console ; une clé distincte par environnement.

## 5. Données personnelles et obligations légales
Le service stocke des données de contact de clients finaux (nom, téléphone, e-mail, adresse, identifiant fiscal). Selon les pays visés (ex. Togo, Sénégal, Côte d'Ivoire, Bénin…), des lois de protection des données s'appliquent (déclaration auprès de l'autorité nationale, information des personnes, durée de conservation, droit d'accès/suppression). **Faites valider avec un juriste** : ce n'est pas un avis juridique. Côté technique, prévoir à terme : export et suppression complète d'un compte/entreprise, durées de conservation, registre des traitements (voir `docs/11_AMELIORATIONS.md`).

## 6. Limites honnêtes
- Rien ne remplace une **revue de sécurité externe** (test d'intrusion) avant un lancement à grande échelle.
- Les tests SQL tournent sur un PostgreSQL de test avec une simulation de Supabase ; un essai sur un vrai projet Supabase `dev` reste à faire (voir `07_TESTS.md`).
- La concurrence (deux requêtes simultanées sur le dernier crédit d'IA) n'est pas testée en parallèle.
- Le chiffrement au repos et en transit est assuré par Supabase/l'hébergeur et HTTPS, pas par ce code.
