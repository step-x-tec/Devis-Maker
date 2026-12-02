# Audit du prototype — pourquoi repartir de zéro

Audit réalisé sur `DEVISPRO_MIGRATION_COMPLETE.sql` (v2+v3) et l'application v11. Les constats « critiques » ont été **relus dans le code** ; ils ne sont pas théoriques.

> ⚠️ Conséquence : l'affirmation de isolation des données de l'ancien `SECURITE.md` était **trop optimiste**. Tant que le prototype est branché sur le projet Supabase actuel avec de vrais utilisateurs, appliquer le correctif d'urgence ci-dessous.

## Critiques

| # | Constat | Où | Effet |
|---|---|---|---|
| C1 | Policy `tenants_own` en `FOR ALL` : tout membre peut **UPDATE** sa ligne `tenants`, y compris `plan`, `plan_expires_at`, `suspended_at`. | SQL l.102 | Un utilisateur peut se donner le plan Enterprise sans payer, depuis la console du navigateur avec la clé `anon` publique. |
| C2 | Policy `profiles_own` en `FOR ALL` sur `id = auth.uid()` : l'utilisateur peut modifier **sa propre** ligne, dont `tenant_id` et `role`. | SQL l.132 | Il peut se rattacher au tenant d'un autre (s'il en connaît l'UUID) ou s'auto-promouvoir `owner`. Et `profiles_team`/`tenants_own` se fondent sur `profiles.tenant_id` : la frontière d'isolation est une colonne **modifiable par l'utilisateur**. |
| C3 | Clés de licence stockées **en clair** (`key VARCHAR(32)`), lisibles par tous les membres du tenant. | SQL l.434, l.460 | Un employé ou un compte compromis peut copier et revendre une clé. |
| C4 | Un trigger `auth.users` fragile a déjà bloqué des inscriptions (« Database error saving new user »). | handle_new_user | Création de compte cassée par une erreur de logique métier. |
| C5 | Aucune limite de plan côté serveur : tout repose sur le JavaScript. | app | Contournable depuis la console. |

## Élevés

- Edge Function `ai-proxy` : CORS `*`, rate-limit **en mémoire** (`Map`) donc remis à zéro à chaque démarrage à froid et non partagé entre instances, quotas par heure ≠ quotas du plan, insertion d'audit qui avale les erreurs.
- Tout le code dans un seul fichier HTML (~450 Ko) : pas de tests, pas de typage, templates PDF en concaténation de chaînes (source de nombreux bugs : variables non définies, templates introuvables).
- Admin dans le même modèle que l'app, sans MFA obligatoire ; RPC admin vérifiant seulement l'appartenance à `platform_admins`.
- Déploiement par « copier-coller de SQL » : pas de migrations versionnées, ordre d'exécution fragile (erreurs `column does not exist`, `already member of publication`).
- Clé Groq saisie côté client par l'utilisateur dans `localStorage`.

## Moyens

- Aucune CI, aucun scan de secrets, un seul environnement.
- Pas de sauvegarde / restauration testée.
- Annuaires d'e-mails (confirmation) dépendants du SMTP par défaut de Supabase (limité, peu fiable en production).
- Données personnelles clients (BTP) sans politique de rétention ni export.

## Correctif d'urgence sur le prototype actuel (à faire maintenant si des vrais utilisateurs s'en servent)

À exécuter dans l'éditeur SQL du projet actuel :

```sql
-- C1 : plus aucun UPDATE/DELETE direct des tenants par les utilisateurs
drop policy if exists "tenants_own" on public.tenants;
create policy tenants_select on public.tenants for select to authenticated
  using (id in (select tenant_id from public.profiles where id = auth.uid()));

-- C2 : un utilisateur ne peut modifier que ses champs « identité »
drop policy if exists "profiles_own" on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant  update (first_name, last_name, phone, avatar_url) on public.profiles to authenticated;
```

Limites de ce correctif : il peut casser des écrans du prototype qui modifient directement `tenants` (les changements de nom d'entreprise, par exemple) — d'où l'intérêt de la V2 plutôt que de rafistoler. Il ne traite pas C3 (clés en clair).

## Ce que la V2 change

Chaque point est couvert par un test dans `supabase/tests/security_regression.sql` : plan non modifiable par le client (C1), appartenance par table `memberships` + colonnes protégées (C2), clés hachées (C3), trigger d'inscription minimal + RPC `create_tenant` (C4), limites de plan par trigger (C5), admin plateforme avec MFA `aal2`, audit immuable, migrations versionnées + CI.
