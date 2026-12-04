-- =====================================================================
--  Tests de la migration 0006 : chantiers, avancement par ligne, dépenses
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/projects.sql
--  Exécuté dans une transaction annulée à la fin (ROLLBACK).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set q1    '11111111-1111-4111-8111-111111111111'
\set q2    '22222222-2222-4222-8222-222222222222'
\set qb    '33333333-3333-4333-8333-333333333333'
\set p1    '44444444-4444-4444-8444-444444444444'
\set p2    '55555555-5555-4555-8555-555555555555'
\set pb    '66666666-6666-4666-8666-666666666666'
\set e1    '77777777-7777-4777-8777-777777777777'
\set e2    '88888888-8888-4888-8888-888888888888'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test');

select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob');
select public.create_tenant('Bob Construction') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer');

-- Devis d'Alice (2 lignes) et de Bob (1 ligne)
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, created_by) values (:'q1', :'ta', 'Villa R+1', :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price) values
  (:'ta', :'q1', 1, 'Fouilles', 'm3', 10, 4000), (:'ta', :'q1', 2, 'Béton', 'm3', 5, 90000);
reset role;
select test.login(:'bob');
insert into public.quotes (id, tenant_id, title, created_by) values (:'qb', :'tb', 'Atelier', :'bob');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'tb', :'qb', 1, 'Dalle', 1, 1000);
reset role;

-- ---------------------------------------------------------------------
-- 1. Démarrer un chantier
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.throws(format($$insert into public.projects (id, tenant_id, quote_id, name, created_by) values (%L, %L, %L, 'Villa', %L)$$, :'p1', :'ta', :'q1', :'alice'),
                   'pas de chantier sur un devis brouillon', 'quote_not_accepted');
update public.quotes set status = 'accepted' where id = :'q1';
select test.throws(format($$insert into public.projects (id, tenant_id, quote_id, name, created_by) values (%L, %L, %L, 'Villa', %L)$$, :'p1', :'ta', :'q1', :'bob'),
                   'created_by doit être l''utilisateur connecté', 'row-level security');
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p1', :'ta', :'q1', 'Villa R+1', :'alice');
select test.ok((select status = 'active' and started_on = current_date and due_on is null from public.projects where id = :'p1'),
               'chantier actif, démarré aujourd''hui');
select test.ok((select count(*) = 2 and bool_and(pct = 0 and project_id = :'p1'::uuid and quote_id = :'q1'::uuid) from public.item_progress),
               'une ligne d''avancement à 0 % est créée pour chaque ligne du devis');
select test.throws(format($$insert into public.projects (tenant_id, quote_id, name, created_by) values (%L, %L, 'Doublon', %L)$$, :'ta', :'q1', :'alice'),
                   'un devis ne donne qu''un seul chantier', 'projects_quote_id_key');
select test.throws(format($$update public.projects set due_on = current_date - 1 where id = %L$$, :'p1'),
                   'échéance avant le démarrage refusée', 'check');
select test.throws(format($$update public.projects set status = 'zombie' where id = %L$$, :'p1'), 'statut inconnu refusé', 'check');
select test.affects(format($$update public.projects set status = 'paused', due_on = current_date + 60, notes = 'Pluie' where id = %L$$, :'p1'), 1, 'Alice modifie son chantier');
select test.throws($$update public.projects set quote_id = gen_random_uuid()$$, 'quote_id d''un chantier non modifiable', 'permission denied');
select test.throws($$update public.projects set tenant_id = gen_random_uuid()$$, 'tenant_id d''un chantier non modifiable', 'permission denied');

-- Le devis ne peut plus quitter « accepté » tant que le chantier existe
select test.throws(format($$update public.quotes set status = 'sent' where id = %L$$, :'q1'), 'devis verrouillé par son chantier', 'project_exists');
reset role;

-- Un autre tenant ne peut ni voir, ni créer sur le devis d'Alice
select test.login(:'bob');
select test.ok((select count(*) from public.projects) = 0 and (select count(*) from public.item_progress) = 0,
               'Bob ne voit ni chantier ni avancement d''Alice');
select test.throws(format($$insert into public.projects (tenant_id, quote_id, name, created_by) values (%L, %L, 'Vol', %L)$$, :'tb', :'q1', :'bob'),
                   'Bob ne peut pas démarrer un chantier sur le devis d''Alice (le garde-fou ne voit pas ce devis)', 'quote_not_accepted');
select test.throws(format($$insert into public.projects (tenant_id, quote_id, name, created_by) values (%L, %L, 'Vol', %L)$$, :'ta', :'q1', :'bob'),
                   'Bob ne peut pas écrire dans le tenant d''Alice', 'row-level security');
select test.affects($$update public.projects set name = 'Piraté'$$, 0, 'Bob ne modifie pas le chantier d''Alice');
select test.affects($$delete from public.projects$$, 0, 'Bob ne supprime pas le chantier d''Alice');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.projects) = 1, 'une lectrice voit les chantiers de son entreprise');
select test.affects($$update public.projects set name = 'x'$$, 0, 'une lectrice ne modifie pas un chantier');
reset role;

select test.anon();
select test.throws('select * from public.projects', 'anon : aucun accès aux chantiers', 'permission denied');
select test.throws('select * from public.item_progress', 'anon : aucun accès à l''avancement', 'permission denied');
select test.throws('select * from public.project_expenses', 'anon : aucun accès aux dépenses', 'permission denied');
reset role;

-- ---------------------------------------------------------------------
-- 2. Avancement
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.affects(format($$update public.item_progress set pct = 50 where quote_id = %L and pct = 0 and item_id = (select id from public.quote_items where position = 1 and quote_id = %L)$$, :'q1', :'q1'),
                    1, 'Alice règle l''avancement d''une ligne');
select test.affects(format($$update public.item_progress set pct = 100.00 where quote_id = %L$$, :'q1'), 2, 'avancement de toutes les lignes à 100 %');
select test.throws($$update public.item_progress set pct = 100.01$$, 'avancement > 100 % refusé', 'check');
select test.throws($$update public.item_progress set pct = -1$$, 'avancement négatif refusé', 'check');
select test.throws($$update public.item_progress set project_id = gen_random_uuid()$$, 'project_id non modifiable', 'permission denied');
select test.throws($$update public.item_progress set item_id = gen_random_uuid()$$, 'item_id non modifiable', 'permission denied');
select test.throws($$delete from public.item_progress$$, 'l''utilisateur ne supprime pas l''avancement', 'permission denied');
select test.throws(format($$insert into public.item_progress (item_id, tenant_id, quote_id, project_id) values (gen_random_uuid(), %L, %L, %L)$$, :'ta', :'q1', :'p1'),
                   'l''utilisateur ne crée pas d''avancement', 'permission denied');
reset role;

select test.login(:'carol');
select test.affects($$update public.item_progress set pct = 0$$, 0, 'une lectrice ne modifie pas l''avancement');
reset role;
select test.login(:'bob');
select test.affects($$update public.item_progress set pct = 0$$, 0, 'Bob ne modifie pas l''avancement d''Alice');
reset role;

-- ---------------------------------------------------------------------
-- 3. Dépenses
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.project_expenses (id, tenant_id, project_id, kind, label, amount, created_by) values (:'e1', :'ta', :'p1', 'material', 'Ciment 20 sacs', 110000, :'alice');
insert into public.project_expenses (id, tenant_id, project_id, incurred_on, kind, label, amount, qty, unit, supplier, created_by)
  values (:'e2', :'ta', :'p1', current_date - 2, 'labor', 'Maçon', 22500, 3, 'j', 'Équipe Koffi', :'alice');
select test.ok((select count(*) = 2 and sum(amount) = 132500 from public.project_expenses), 'Alice saisit des dépenses');
select test.ok((select incurred_on = current_date from public.project_expenses where id = :'e1'), 'date du jour par défaut');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'material', 'Zéro', 0, %L)$$, :'ta', :'p1', :'alice'),
                   'montant nul refusé', 'check');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'material', 'Négatif', -5, %L)$$, :'ta', :'p1', :'alice'),
                   'montant négatif refusé', 'check');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'magie', 'x', 1, %L)$$, :'ta', :'p1', :'alice'),
                   'nature inconnue refusée', 'check');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'other', '   ', 1, %L)$$, :'ta', :'p1', :'alice'),
                   'libellé vide refusé', 'check');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, incurred_on, kind, label, amount, created_by) values (%L, %L, date '1999-12-31', 'other', 'Ancien', 1, %L)$$, :'ta', :'p1', :'alice'),
                   'date antérieure à 2000 refusée', 'check');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'other', 'Faux auteur', 1, %L)$$, :'ta', :'p1', :'bob'),
                   'created_by doit être l''utilisateur connecté', 'row-level security');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'other', 'Autre tenant', 1, %L)$$, :'tb', :'p1', :'alice'),
                   'dépense dans un autre tenant refusée', 'row-level security');
select test.affects(format($$update public.project_expenses set amount = 120000, label = 'Ciment 22 sacs', kind = 'material' where id = %L$$, :'e1'), 1, 'Alice corrige une dépense');
select test.throws($$update public.project_expenses set project_id = gen_random_uuid()$$, 'project_id d''une dépense non modifiable', 'permission denied');
select test.throws($$update public.project_expenses set tenant_id = gen_random_uuid()$$, 'tenant_id d''une dépense non modifiable', 'permission denied');
select test.throws($$update public.project_expenses set created_by = gen_random_uuid()$$, 'created_by non modifiable', 'permission denied');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.project_expenses) = 0, 'Bob ne voit pas les dépenses d''Alice');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'other', 'Vol', 1, %L)$$, :'tb', :'p1', :'bob'),
                   'Bob ne peut pas saisir une dépense sur le chantier d''Alice', 'foreign key');
select test.affects($$update public.project_expenses set amount = 1$$, 0, 'Bob ne modifie pas les dépenses d''Alice');
select test.affects($$delete from public.project_expenses$$, 0, 'Bob ne supprime pas les dépenses d''Alice');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.project_expenses) = 2, 'une lectrice voit les dépenses');
select test.throws(format($$insert into public.project_expenses (tenant_id, project_id, kind, label, amount, created_by) values (%L, %L, 'other', 'x', 1, %L)$$, :'ta', :'p1', :'carol'),
                   'une lectrice ne saisit pas de dépense', 'row-level security');
select test.affects($$delete from public.project_expenses$$, 0, 'une lectrice ne supprime pas de dépense');
reset role;

-- ---------------------------------------------------------------------
-- 4. Suppressions
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.affects(format($$delete from public.project_expenses where id = %L$$, :'e2'), 1, 'Alice supprime une dépense');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 1, 'Alice supprime son chantier');
select test.ok((select count(*) from public.project_expenses) = 0 and (select count(*) from public.item_progress) = 0,
               'dépenses et avancement disparaissent avec le chantier');
select test.ok((select count(*) from public.quote_items where quote_id = :'q1') = 2, 'les lignes du devis sont intactes');
-- Le chantier supprimé, le devis redevient libre : on peut le repasser en « envoyé » puis redémarrer plus tard
select test.affects(format($$update public.quotes set status = 'sent' where id = %L$$, :'q1'), 1, 'devis libéré une fois le chantier supprimé');
reset role;

-- ---------------------------------------------------------------------
-- 5. Migration 0007 : index et verrou du garde de démarrage
-- ---------------------------------------------------------------------
select test.ok((select count(*) = 2 from pg_indexes where schemaname = 'public' and indexname in ('project_expenses_tenant_idx', 'item_progress_tenant_idx')),
               'index tenant_id présents (plafond de lignes sans balayage complet)');
select test.ok((select p.prosrc ilike '%for share%' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'projects_guard'),
               'le garde de démarrage verrouille le devis (FOR SHARE)');

rollback;
\echo
\echo '=== TESTS 0006 : PASSÉS ==='
