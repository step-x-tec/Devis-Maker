-- =====================================================================
--  Tests de la migration 0019 : journal de chantier (site_logs) et réserves (site_snags)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/site_journal.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-0000000000c1'
\set mia   '00000000-0000-0000-0000-0000000000c2'
\set q1  'a1111111-1111-4111-8111-111111111111'
\set p1  'b1111111-1111-4111-8111-111111111111'
\set l1  'c1111111-1111-4111-8111-111111111111'
\set l2  'c2222222-2222-4222-8222-222222222222'
\set s1  'd1111111-1111-4111-8111-111111111111'
\set s2  'd2222222-2222-4222-8222-222222222222'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test'), (:'mia', 'mia@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'enterprise' where id in (:'ta', :'tb');
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer'), (:'ta', :'mia', 'member');

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q1', :'ta', 'Villa', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000);
update public.quotes set status = 'accepted' where id = :'q1';
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p1', :'ta', :'q1', 'Villa', :'alice');

-- ---------------------------------------------------------------------
-- 1. Écriture et lecture selon le rôle
-- ---------------------------------------------------------------------
insert into public.site_logs (id, tenant_id, project_id, log_on, weather, workers, summary, issues, created_by)
  values (:'l1', :'ta', :'p1', '2026-12-10', 'rain', 8, 'Coulage de la dalle du salon', 'Pluie à 15 h : arrêt 1 h', :'alice');
insert into public.site_snags (id, tenant_id, project_id, title, detail, location, created_by)
  values (:'s1', :'ta', :'p1', 'Fissure au plafond', 'Environ 40 cm', 'Chambre 2', :'alice');
select test.ok((select status = 'open' and resolved_on is null from public.site_snags where id = :'s1'), 'une réserve naît ouverte, sans date de levée');
reset role;

select test.login(:'mia');
insert into public.site_logs (id, tenant_id, project_id, summary, created_by) values (:'l2', :'ta', :'p1', 'Ferraillage poteaux', :'mia');
select test.ok((select count(*) = 2 from public.site_logs where project_id = :'p1'), 'membre : écrit et lit le journal');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, 'Au nom d''un autre', %L)$$, :'ta', :'p1', :'alice'),
                   'membre : ne signe pas une entrée au nom d''un autre', 'row-level security');
reset role;

select test.login(:'vic');
select test.ok((select count(*) = 2 from public.site_logs where project_id = :'p1') and (select count(*) = 1 from public.site_snags where project_id = :'p1'),
               'lecteur : lit le journal et les réserves');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, 'x', %L)$$, :'ta', :'p1', :'vic'),
                   'lecteur : n''écrit pas dans le journal', 'row-level security');
select test.throws(format($$insert into public.site_snags (tenant_id, project_id, title, created_by) values (%L, %L, 'x', %L)$$, :'ta', :'p1', :'vic'),
                   'lecteur : ne crée pas de réserve', 'row-level security');
select test.affects(format($$update public.site_logs set summary = 'modifié' where id = %L$$, :'l1'), 0, 'lecteur : ne modifie pas une entrée');
select test.affects(format($$delete from public.site_logs where id = %L$$, :'l1'), 0, 'lecteur : ne supprime pas une entrée');
select test.affects(format($$delete from public.site_snags where id = %L$$, :'s1'), 0, 'lecteur : ne supprime pas une réserve');
reset role;

select test.login(:'bob');
select test.ok((select count(*) = 0 from public.site_logs) and (select count(*) = 0 from public.site_snags), 'autre entreprise : ne voit ni journal ni réserve');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, 'intrus', %L)$$, :'tb', :'p1', :'bob'),
                   'autre entreprise : ne peut pas rattacher une entrée à un chantier d''autrui', 'foreign key');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, 'intrus', %L)$$, :'ta', :'p1', :'bob'),
                   'autre entreprise : ne peut pas écrire chez autrui', 'row-level security');
select test.affects(format($$update public.site_snags set title = 'piraté' where id = %L$$, :'s1'), 0, 'autre entreprise : ne modifie pas une réserve');
reset role;

-- ---------------------------------------------------------------------
-- 2. Contraintes de données
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, '   ', %L)$$, :'ta', :'p1', :'alice'), 'entrée sans texte refusée', 'site_logs_summary_check');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, weather, created_by) values (%L, %L, 'x', 'neige', %L)$$, :'ta', :'p1', :'alice'), 'météo inconnue refusée', 'site_logs_weather_check');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, workers, created_by) values (%L, %L, 'x', -1, %L)$$, :'ta', :'p1', :'alice'), 'effectif négatif refusé', 'site_logs_workers_check');
select test.throws(format($$insert into public.site_logs (tenant_id, project_id, summary, created_by) values (%L, %L, repeat('a', 2001), %L)$$, :'ta', :'p1', :'alice'), 'texte de plus de 2000 caractères refusé', 'site_logs_summary_check');
select test.throws(format($$insert into public.site_snags (tenant_id, project_id, title, created_by) values (%L, %L, '', %L)$$, :'ta', :'p1', :'alice'), 'réserve sans titre refusée', 'site_snags_title_check');
-- Colonnes que le client ne peut pas écrire à la création / ne peut jamais changer
select test.throws(format($$insert into public.site_snags (tenant_id, project_id, title, status, created_by) values (%L, %L, 'x', 'resolved', %L)$$, :'ta', :'p1', :'alice'), 'une réserve ne peut pas être créée déjà levée', 'permission denied');
select test.throws(format($$update public.site_logs set tenant_id = %L where id = %L$$, :'tb', :'l1'), 'tenant_id d''une entrée non modifiable', 'permission denied');
select test.throws(format($$update public.site_logs set project_id = %L where id = %L$$, :'p1', :'l1'), 'project_id d''une entrée non modifiable', 'permission denied');
select test.throws(format($$update public.site_snags set project_id = %L where id = %L$$, :'p1', :'s1'), 'project_id d''une réserve non modifiable', 'permission denied');

-- Levée d'une réserve : date obligatoire ; réouverture : date effacée
select test.throws(format($$update public.site_snags set status = 'resolved' where id = %L$$, :'s1'), 'lever une réserve sans date est refusé', 'site_snags_resolved_check');
select test.throws(format($$update public.site_snags set resolved_on = '2026-12-12' where id = %L$$, :'s1'), 'une date de levée sur une réserve ouverte est refusée', 'site_snags_resolved_check');
select test.affects(format($$update public.site_snags set status = 'resolved', resolved_on = '2026-12-12' where id = %L$$, :'s1'), 1, 'lever une réserve avec sa date');
select test.throws(format($$update public.site_snags set status = 'open' where id = %L$$, :'s1'), 'rouvrir sans effacer la date est refusé', 'site_snags_resolved_check');
select test.affects(format($$update public.site_snags set status = 'open', resolved_on = null where id = %L$$, :'s1'), 1, 'rouvrir une réserve');

-- ---------------------------------------------------------------------
-- 3. Suppressions : tracées si directes, silencieuses en cascade
-- ---------------------------------------------------------------------
insert into public.site_snags (id, tenant_id, project_id, title, created_by) values (:'s2', :'ta', :'p1', 'Peinture à reprendre', :'alice');
reset role;
select test.login(:'mia');
select test.affects(format($$delete from public.site_snags where id = %L$$, :'s2'), 1, 'membre : supprime une réserve');
select test.affects(format($$delete from public.site_logs where id = %L$$, :'l2'), 1, 'membre : supprime une entrée de journal');
reset role;
select test.ok((select count(*) = 1 from public.audit_log where action = 'site_snags.delete' and entity_id = :'s2')
               and (select count(*) = 1 from public.audit_log where action = 'site_logs.delete' and entity_id = :'l2'),
               'les suppressions directes sont tracées (identifiants seulement)');

delete from public.projects where id = :'p1';
select test.ok(not exists (select 1 from public.site_logs where project_id = :'p1') and not exists (select 1 from public.site_snags where project_id = :'p1'),
               'supprimer le chantier supprime son journal et ses réserves');
select test.ok(not exists (select 1 from public.audit_log where action = 'site_logs.delete' and entity_id = :'l1')
               and not exists (select 1 from public.audit_log where action = 'site_snags.delete' and entity_id = :'s1'),
               'la cascade ne fait pas de bruit d''audit');

\echo === TESTS 0019 : PASSÉS ===
rollback;
