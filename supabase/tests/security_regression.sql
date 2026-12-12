-- =====================================================================
--  Tests de non-régression sécurité (isolation, escalade, limites, licences)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/security_regression.sql
--  Tout est exécuté dans une transaction annulée à la fin (ROLLBACK).
--  Un test qui échoue => erreur FAIL => code de sortie non nul => CI rouge.
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set root  '00000000-0000-0000-0000-00000000000d'

begin;

\ir helpers.sql

-- ---------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values
  (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test'), (:'root', 'root@test');
insert into public.platform_admins (user_id) values (:'root');

select test.ok((select count(*) from public.profiles) = 4, 'inscription => profil créé par trigger minimal');

-- ---------------------------------------------------------------------
-- 1. Isolation entre tenants
-- ---------------------------------------------------------------------
select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
insert into public.clients (tenant_id, name) values (:'ta', 'Client A1');
reset role;

select test.login(:'bob');
select public.create_tenant('Bob Construction') as tb \gset

select test.ok((select count(*) from public.clients) = 0,           'bob ne voit aucun client de alice');
select test.ok((select count(*) from public.tenants) = 1,           'bob ne voit que son tenant');
select test.throws(format($$insert into public.clients (tenant_id, name) values (%L, 'intrus')$$, :'ta'),
                   'bob ne peut pas écrire dans le tenant de alice', 'row-level security');
select test.affects(format($$update public.tenants set name = 'hack' where id = %L$$, :'ta'), 0,
                    'bob ne peut pas renommer le tenant de alice');
select test.affects(format($$delete from public.clients where tenant_id = %L$$, :'ta'), 0,
                    'bob ne peut pas supprimer les clients de alice');
reset role;

-- ---------------------------------------------------------------------
-- 2. Escalade de privilèges (les failles C1-C3 du prototype)
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.throws(format($$update public.tenants set plan_code = 'enterprise' where id = %L$$, :'ta'),
                   'alice ne peut PAS se donner un plan', 'permission denied');
select test.throws(format($$update public.tenants set plan_expires_at = now() + interval '10 years' where id = %L$$, :'ta'),
                   'alice ne peut PAS prolonger son abonnement', 'permission denied');
select test.throws(format($$insert into public.memberships (tenant_id, user_id, role) values (%L, %L, 'owner')$$, :'tb', :'alice'),
                   'alice ne peut PAS s''ajouter au tenant de bob', 'permission denied');
select test.throws(format($$update public.clients set tenant_id = %L$$, :'tb'),
                   'alice ne peut PAS déplacer un client vers un autre tenant', 'permission denied');
select test.throws($$select key_hash from public.license_keys$$,
                   'key_hash jamais lisible côté client', 'permission denied');
select test.throws($$update public.audit_log set action = 'x'$$,  'audit_log : UPDATE refusé', 'permission denied');
select test.throws($$delete from public.audit_log$$,              'audit_log : DELETE refusé', 'permission denied');
select test.throws($$select * from public.platform_admins$$,      'platform_admins inaccessible', 'permission denied');
reset role;

select test.anon();
select test.throws($$select * from public.clients$$,              'anon : clients refusé', 'permission denied');
select test.throws($$select public.create_tenant('x')$$,          'anon : create_tenant refusé', 'permission denied');
select test.ok((select count(*) from public.plans) = 4,           'anon : peut lire le catalogue des plans');
reset role;

-- ---------------------------------------------------------------------
-- 3. Limites de plan (plan gratuit : 5 clients, 3 devis)
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.clients (tenant_id, name)
  select :'ta', 'Client A' || g from generate_series(2, 5) g;
select test.throws(format($$insert into public.clients (tenant_id, name) values (%L, 'de trop')$$, :'ta'),
                   '6e client refusé sur plan gratuit', 'plan_limit_reached');

select id as c1 from public.clients where name = 'Client A1' \gset

insert into public.quotes (tenant_id, client_id, title, created_by) values (:'ta', :'c1', 'Villa R+1', :'alice');
insert into public.quotes (tenant_id, title, created_by) values (:'ta', 'Mur de clôture', :'alice');
insert into public.quotes (tenant_id, title, created_by) values (:'ta', 'Dalle', :'alice');
select test.throws(format($$insert into public.quotes (tenant_id, title, created_by) values (%L, 'de trop', %L)$$, :'ta', :'alice'),
                   '4e devis refusé sur plan gratuit', 'plan_limit_reached');
select id as q1 from public.quotes where title = 'Villa R+1' \gset
reset role;

-- ---------------------------------------------------------------------
-- 4. Calcul serveur des montants, numérotation, verrouillage, cohérence inter-tenants
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.ok((select number from public.quotes where id = :'q1') = 'DEV-' || to_char(now(), 'YYYY') || '-0001',
               'numérotation séquentielle côté serveur');

insert into public.quote_items (tenant_id, quote_id, label, qty, unit_price) values
  (:'ta', :'q1', 'Maçonnerie', 2, 1000), (:'ta', :'q1', 'Peinture', 1, 500.50);
select test.ok((select subtotal = 2500.50 and tax_amount = 450.09 and total = 2950.59 from public.quotes where id = :'q1'),
               'totaux calculés par le serveur (TVA 18 %)');

update public.quotes set discount_pct = 10 where id = :'q1';
select test.ok((select discount_amount = 250.05 and tax_amount = 405.08 and total = 2655.53 from public.quotes where id = :'q1'),
               'remise recalculée côté serveur');

select gen_random_uuid() as item_id \gset
insert into public.quote_items (id, tenant_id, quote_id, label, qty, unit_price) values (:'item_id', :'ta', :'q1', 'Ligne à id client', 1, 0);
select test.ok((select count(*) from public.quote_items where id = :'item_id') = 1, 'identifiant généré côté client accepté (UI optimiste)');
delete from public.quote_items where id = :'item_id';

select test.throws(format($$update public.quotes set total = 1 where id = %L$$, :'q1'),
                   'le client ne peut PAS écrire le total', 'permission denied');
select test.throws(format($$insert into public.quotes (tenant_id, title, number, created_by) values (%L, 'x', 'DEV-FAKE', %L)$$, :'ta', :'alice'),
                   'le client ne peut PAS choisir le numéro', 'permission denied');
reset role;

select test.login(:'bob');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label) values (%L, %L, 'x')$$, :'tb', :'q1'),
                   'ligne rattachée au devis d''un autre tenant refusée (FK composite)', 'violates');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label) values (%L, %L, 'x')$$, :'ta', :'q1'),
                   'ligne écrite avec le tenant_id d''un autre tenant refusée (RLS)', 'violates');
select test.throws(format($$insert into public.quotes (tenant_id, client_id, title, created_by) values (%L, %L, 'x', %L)$$, :'tb', :'c1', :'bob'),
                   'devis lié à un client d''un autre tenant refusé', 'violates');
reset role;

select test.login(:'alice');
update public.quotes set status = 'accepted' where id = :'q1';
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label) values (%L, %L, 'tardif')$$, :'ta', :'q1'),
                   'devis accepté verrouillé', 'quote_locked');
select test.throws(format($$update public.quotes set tva_rate = 0 where id = %L$$, :'q1'),
                   'devis accepté : le taux de TVA est figé', 'quote_locked');
select test.throws(format($$update public.quotes set discount_pct = 50 where id = %L$$, :'q1'),
                   'devis accepté : la remise est figée', 'quote_locked');
select test.affects(format($$delete from public.quotes where id = %L$$, :'q1'), 0,
                    'devis accepté non supprimable');
reset role;

-- ---------------------------------------------------------------------
-- 5. Licences : hachées, MFA admin, anti-rejeu, anti-brute-force
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.throws($$select * from public.admin_generate_license_keys('pro', 30, 1)$$,
                   'non-admin ne peut pas générer de clés', 'forbidden');
reset role;

select test.login(:'root', 'aal1');
select test.throws($$select * from public.admin_generate_license_keys('pro', 30, 1)$$,
                   'admin SANS MFA (aal1) refusé', 'forbidden');
reset role;

select test.login(:'root', 'aal2');
select license_key as k1 from public.admin_generate_license_keys('pro', 30, 1) \gset
select license_key as k2 from public.admin_generate_license_keys('starter', 10, 1) \gset
reset role;

select test.ok((select count(*) from public.license_keys where key_hash = :'k1') = 0
           and (select count(*) from public.license_keys where key_hash ~ '^[0-9a-f]{64}$') = 2,
               'clés stockées hachées, jamais en clair');

select test.login(:'bob');
select test.throws(format($$select public.redeem_license(%L, %L)$$, :'ta', :'k1'),
                   'bob ne peut pas activer une clé sur le tenant de alice', 'forbidden');
reset role;

select test.login(:'alice');
select test.ok((public.redeem_license(:'ta', 'DPRO-0000-0000-0000-0000-0000') ->> 'ok') = 'false', 'fausse clé refusée');
select test.ok((public.redeem_license(:'ta', :'k1') ->> 'ok') = 'true',                            'bonne clé acceptée');
select test.ok((select plan_code = 'pro' and plan_expires_at > now() + interval '29 days'
                  from public.tenants where id = :'ta'),                                            'plan pro activé 30 jours (via RPC)');
select test.ok((public.redeem_license(:'ta', :'k1') ->> 'ok') = 'false',                           'clé déjà utilisée refusée (anti-rejeu)');
select public.redeem_license(:'ta', 'x1');
select public.redeem_license(:'ta', 'x2');
select public.redeem_license(:'ta', 'x3');
select test.throws(format($$select public.redeem_license(%L, %L)$$, :'ta', :'k1'),
                   '6e tentative en 15 min bloquée (anti brute-force)', 'too_many_attempts');
reset role;

select test.login(:'bob');
select test.ok((public.redeem_license(:'tb', lower(replace(:'k2', '-', ''))) ->> 'ok') = 'true',
               'clé acceptée sans tirets / en minuscules');
reset role;
update public.tenants set plan_expires_at = now() - interval '1 day' where id = :'tb';
select test.ok(private.effective_plan(:'tb'::uuid) = 'free', 'plan expiré => retombe sur free');

-- ---------------------------------------------------------------------
-- 6. Rôles et suspension
-- ---------------------------------------------------------------------
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer');

select test.login(:'carol');
select test.ok((select count(*) from public.clients where tenant_id = :'ta') = 5, 'viewer peut lire');
select test.throws(format($$insert into public.clients (tenant_id, name) values (%L, 'x')$$, :'ta'),
                   'viewer ne peut pas écrire', 'row-level security');
reset role;

update public.tenants set suspended_at = now() where id = :'ta';
select test.login(:'alice');
select test.throws(format($$insert into public.clients (tenant_id, name) values (%L, 'x')$$, :'ta'),
                   'tenant suspendu : création refusée', 'row-level security');
select test.affects(format($$update public.clients set name = 'z' where tenant_id = %L$$, :'ta'), 0,
                    'tenant suspendu : modification refusée');
reset role;
update public.tenants set suspended_at = null where id = :'ta';

-- ---------------------------------------------------------------------
-- 7. Audit immuable
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.ok((select count(*) from public.audit_log where action = 'license.redeemed') = 1, 'alice voit l''audit de son tenant');
select test.ok((select count(*) from public.audit_log where tenant_id = :'tb') = 0,           'alice ne voit pas l''audit de bob');
reset role;
select test.throws($$update public.audit_log set action = 'x'$$,  'audit immuable même pour le propriétaire (UPDATE)',   'append_only');
select test.throws($$delete from public.audit_log$$,              'audit immuable même pour le propriétaire (DELETE)',   'append_only');
select test.throws($$truncate public.audit_log$$,                 'audit immuable même pour le propriétaire (TRUNCATE)', 'append_only');

-- ---------------------------------------------------------------------
-- 8. Support
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.support_threads (tenant_id, created_by, subject) values (:'ta', :'alice', 'Question facture');
select id as th from public.support_threads \gset
insert into public.support_messages (thread_id, tenant_id, author_id, author_kind, body)
  values (:'th', :'ta', :'alice', 'user', 'Bonjour');
select test.throws(format($$insert into public.support_messages (thread_id, tenant_id, author_id, author_kind, body) values (%L, %L, %L, 'staff', 'faux support')$$, :'th', :'ta', :'alice'),
                   'un utilisateur ne peut pas se faire passer pour le support', 'row-level security');
select test.throws(format($$insert into public.support_messages (thread_id, tenant_id, author_id, author_kind, body) values (%L, %L, %L, 'user', 'usurpation')$$, :'th', :'ta', :'bob'),
                   'un utilisateur ne peut pas écrire au nom d''un autre', 'row-level security');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.support_threads) = 0, 'bob ne voit pas les conversations de alice');
select test.ok((select count(*) from public.support_messages) = 0, 'bob ne voit pas les messages de alice');
select test.throws(format($$insert into public.support_messages (thread_id, tenant_id, author_id, body) values (%L, %L, %L, 'x')$$, :'th', :'tb', :'bob'),
                   'bob ne peut pas poster dans la conversation de alice', 'violates');
reset role;

select test.login(:'root', 'aal1');
select test.ok((select count(*) from public.support_threads) = 0, 'support sans MFA : aucune conversation visible');
reset role;
select test.login(:'root', 'aal2');
select test.ok((select count(*) from public.support_threads) = 1, 'support avec MFA : voit la conversation');
insert into public.support_messages (thread_id, tenant_id, author_id, author_kind, body)
  values (:'th', :'ta', :'root', 'staff', 'Nous regardons ça.');
select test.ok((select count(*) from public.quotes) = 0, 'le support ne voit PAS les devis des clients (minimisation)');
reset role;
select test.login(:'alice');
select test.ok((select count(*) from public.support_messages where thread_id = :'th') = 2, 'alice voit la réponse du support');
reset role;

-- ---------------------------------------------------------------------
-- 9. Contrôles structurels (filets de sécurité pour les futures migrations)
-- ---------------------------------------------------------------------
select test.ok((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity) = 0,
               'toutes les tables public ont RLS activé');

select test.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname in ('public','private') and p.prosecdef
                   and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) = 0,
               'toutes les fonctions SECURITY DEFINER fixent search_path');

-- Exception voulue (0015, demande de prix fournisseur) : exactement ces deux fonctions, protégées par jeton secret
select test.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
                   and p.proname not in ('rfq_get', 'rfq_submit')) = 0,
               'anon ne peut exécuter aucune fonction public hors rfq_get / rfq_submit');

select test.ok(not has_function_privilege('authenticated', 'private.write_audit(uuid,text,text,text,jsonb)', 'execute'),
               'authenticated ne peut pas écrire directement dans l''audit');

select test.ok((select count(*) from information_schema.role_table_grants
                 where grantee = 'anon' and table_schema = 'public' and table_name <> 'plans') = 0,
               'anon n''a de droits sur aucune table sauf plans');

rollback;
\echo
\echo '=== TOUS LES TESTS DE SÉCURITÉ SONT PASSÉS ==='
