-- =====================================================================
--  Tests de la migration 0008 : profil d'entreprise pour l'impression
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/company_profile.sql
--  Exécuté dans une transaction annulée à la fin (ROLLBACK).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set dave  '00000000-0000-0000-0000-00000000000d'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test'), (:'dave', 'dave@test');

select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob');
select public.create_tenant('Bob Construction') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer'), (:'ta', :'dave', 'member');

-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.ok((select count(*) = 0 from public.company_profiles), 'aucun profil à la création de l''entreprise (créé à la première sauvegarde)');
insert into public.company_profiles (tenant_id, legal_name, address, phone, tax_id, accent, template)
  values (:'ta', 'Alice BTP SARL', 'Lomé, Togo', '+228 90 00 00 00', 'NIF 1000123', '#0f766e', 'moderne');
select test.ok((select show_signature and show_amount_words and not show_breakdown and template = 'moderne' and accent = '#0f766e' from public.company_profiles),
               'profil créé, options par défaut cohérentes');
select test.throws(format($$insert into public.company_profiles (tenant_id) values (%L)$$, :'ta'), 'un seul profil par entreprise', 'company_profiles_pkey');
select test.affects(format($$update public.company_profiles set payment_info = 'Mobile Money : 90 00 00 00', show_breakdown = true where tenant_id = %L$$, :'ta'), 1, 'Alice modifie le profil');
select test.throws($$update public.company_profiles set tenant_id = gen_random_uuid()$$, 'tenant_id non modifiable', 'permission denied');
select test.throws($$update public.company_profiles set accent = 'rouge'$$, 'couleur invalide refusée', 'check');
select test.throws($$update public.company_profiles set accent = '#12345'$$, 'couleur trop courte refusée', 'check');
select test.throws($$update public.company_profiles set template = 'Mon Modèle!'$$, 'nom de modèle invalide refusé', 'check');
select test.throws($$update public.company_profiles set tagline = repeat('x', 161)$$, 'slogan trop long refusé', 'check');
select test.throws($$delete from public.company_profiles$$, 'pas de suppression côté client', 'permission denied');

-- Logo : PNG/JPEG/WebP en data-URL uniquement, borné
select test.affects($$update public.company_profiles set logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='$$, 1, 'logo PNG accepté');
select test.affects($$update public.company_profiles set logo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='$$, 1, 'logo JPEG accepté');
select test.affects($$update public.company_profiles set logo = null$$, 1, 'logo retiré');
select test.throws($$update public.company_profiles set logo = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='$$, 'SVG refusé (peut contenir du script)', 'check');
select test.throws($$update public.company_profiles set logo = 'https://exemple.com/logo.png'$$, 'URL externe refusée', 'check');
select test.throws($$update public.company_profiles set logo = 'data:image/png;base64,AAAA" onerror="alert(1)'$$, 'charge utile hors base64 refusée', 'check');
select test.throws($$update public.company_profiles set logo = 'data:text/html;base64,PHNjcmlwdD4='$$, 'type non image refusé', 'check');
select test.throws($$update public.company_profiles set logo = 'data:image/png;base64,' || repeat('A', 262144)$$, 'logo trop gros refusé', 'check');
reset role;

-- Isolation entre entreprises
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.company_profiles), 'Bob ne voit pas le profil d''Alice');
select test.throws(format($$insert into public.company_profiles (tenant_id) values (%L)$$, :'ta'), 'Bob ne peut pas créer un profil pour Alice', 'row-level security');
select test.affects($$update public.company_profiles set legal_name = 'Piraté'$$, 0, 'Bob ne modifie pas le profil d''Alice');
insert into public.company_profiles (tenant_id, legal_name) values (:'tb', 'Bob SA');
select test.ok((select count(*) = 1 from public.company_profiles), 'Bob a son propre profil');
reset role;

-- Rôles : lecture pour tous les membres, écriture réservée aux propriétaires / administrateurs
select test.login(:'carol');
select test.ok((select count(*) = 1 from public.company_profiles), 'une lectrice voit le profil (pour imprimer)');
select test.affects($$update public.company_profiles set legal_name = 'x'$$, 0, 'une lectrice ne modifie pas le profil');
reset role;
select test.login(:'dave');
select test.ok((select count(*) = 1 from public.company_profiles), 'un membre voit le profil');
select test.affects($$update public.company_profiles set legal_name = 'x'$$, 0, 'un simple membre ne modifie pas le profil (réservé aux administrateurs)');
reset role;

select test.anon();
select test.throws('select * from public.company_profiles', 'anon : aucun accès au profil', 'permission denied');
reset role;

-- Suppression de l'entreprise : le profil disparaît avec elle
delete from public.tenants where id = :'tb';
select test.ok((select count(*) = 0 from public.company_profiles where tenant_id = :'tb'), 'profil supprimé avec l''entreprise');

rollback;
\echo
\echo '=== TESTS 0008 : PASSÉS ==='
