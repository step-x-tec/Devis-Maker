# Socle de sécurité (non négociable)

## Règles
1. **Refus par défaut.** RLS activé sur toute table de `public` ; `GRANT` explicites, colonne par colonne. Un test CI échoue si une table n'a pas de RLS.
1 bis. **Seule exception à « rien pour `anon` » (migration 0015, demande de prix fournisseur)** : exactement deux fonctions, `rfq_get(jeton)` et `rfq_submit(jeton, …)`, exécutables sans compte. Garanties : aucune table n'est ouverte ; le jeton (244 bits aléatoires) n'est jamais stocké, seule son empreinte SHA-256 l'est, dans une colonne illisible côté client ; un jeton = une demande, expirable (≤ 90 j), révocable, régénérable ; le fournisseur ne lit que désignations, quantités et unités (jamais les prix de l'entreprise, le client ni le titre du devis) et ne répond qu'une fois ; chaque valeur envoyée est validée par la fonction (format, bornes, appartenance à la demande). Risque résiduel : quiconque détient le lien peut répondre à la place du fournisseur (comme tout lien secret) ; l'entreprise relit toujours la réponse avant application, sauf si elle a choisi l'application automatique. Pas de limitation de débit propre : la force du jeton rend l'énumération impossible. La liste exacte est figée par `supabase/tests/security_baseline.sql`.
2. **L'appartenance n'est jamais une colonne éditable par l'utilisateur.** Elle vit dans `memberships`, modifiable uniquement par RPC.
3. **Le client n'écrit jamais** : plan, expiration, montants, numéros, rôles, statut de suspension, clés de licence.
4. **Fonctions `SECURITY DEFINER`** : `set search_path = ''`, noms qualifiés, placées dans `private` si elles ne sont pas des RPC voulues. `REVOKE` explicite pour `public`/`anon` (Supabase accorde `EXECUTE` par défaut — le script de stubs reproduit ce comportement pour que les tests soient réalistes).
5. **Secrets** : `service_role`, clés IA, secrets de webhook uniquement dans les variables serveur. La clé `anon` est publique par conception ; elle n'est sûre que si la règle 1 est respectée.
6. **Admin** : application séparée, domaine séparé, MFA (`aal2`) exigé dans la base elle-même (pas seulement dans l'interface). Le support ne voit **pas** les devis et clients des entreprises (minimisation) ; l'accès exceptionnel doit être une action tracée.
7. **Audit immuable** : trigger qui interdit UPDATE/DELETE/TRUNCATE, même pour `service_role`. La purge éventuelle passe par une fonction dédiée et tracée.
8. **Entrées** : validées à la frontière (Zod côté serveur) *et* par contraintes `CHECK` en base.
9. **Dépendances** : versions figées (lockfile), mises à jour automatiques surveillées, scan de secrets en CI.
10. **Migrations** : versionnées, relues, jamais éditées après déploiement ; tout changement de droits est accompagné d'un test.

## Garde-fous automatiques (détail : `12_SECURITE_CLES_ET_DONNEES.md`)
- Build refusé si une clé privilégiée se retrouve dans une variable `NEXT_PUBLIC_*` ; `npm run check:security`, `check:architecture`, `check:bundle`.
- `supabase/tests/security_baseline.sql` fige les listes exactes de droits (fonctions, tables, colonnes modifiables, policies).
- CSP à nonce (middleware), en-têtes de sécurité, cookies `Secure`/`SameSite`, redirections internes uniquement.

## Checklist avant la première mise en production
- [ ] `security_regression.sql` exécuté et vert sur `dev` puis `staging` (jamais sur `prod` : il insère des utilisateurs de test). Staging doit avoir exactement les mêmes migrations que prod.
- [ ] Les tests ont été conçus pour un Postgres nu avec stubs ; sur un vrai projet Supabase, vérifier qu'ils passent aussi (non encore fait).
- [ ] Linter de sécurité Supabase (Advisors) : zéro alerte `error`.
- [ ] MFA activé pour tous les comptes `platform_admins` ; au moins deux admins (éviter le point unique de défaillance).
- [ ] Confirmation d'e-mail activée ; **SMTP personnalisé** configuré (le SMTP par défaut est limité et non prévu pour la production).
- [ ] Sauvegardes : activer les sauvegardes quotidiennes de l'offre choisie, et **tester une restauration** sur staging.
- [ ] URLs de redirection Auth limitées aux domaines réels ; CORS des fonctions restreint aux origines de l'app.
- [ ] En-têtes HTTP (CSP, HSTS, X-Frame-Options) configurés ; pas de `unsafe-inline` si évitable.
- [ ] Limitation de débit sur : connexion, inscription, activation de licence (déjà en base), support, IA.
- [ ] Journalisation et alertes (Sentry, échecs d'authentification répétés).
- [ ] Politique de confidentialité, conditions d'utilisation, procédure d'export/suppression des données d'un utilisateur.
- [ ] Rotation documentée des clés (qui, comment, à quelle fréquence).
- [ ] Un test d'intrusion ou une revue indépendante avant l'ouverture à de vrais clients payants.

## Réponse aux incidents (squelette)
Détecter → isoler (suspendre le tenant ou révoquer les clés) → corriger → informer les personnes concernées si des données personnelles sont touchées → rédiger un post-mortem sans recherche de coupable.
