-- =====================================================================
--  Tests de la migration 0012 : suivi de chantier personnalisable
--  (notes/dates, quantités, phases, étapes par ligne, raccourcis de %)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/progress_custom.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set p1 '44444444-4444-4444-8444-444444444444'
\set p2 '55555555-5555-4555-8555-555555555555'
\set ph1 'a1111111-1111-4111-8111-111111111111'
\set ph2 'a2222222-2222-4222-8222-222222222222'
\set ph3 'a3333333-3333-4333-8333-333333333333'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob'); select public.create_tenant('Bob BTP') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer');

-- Deux devis acceptés = deux chantiers chez Alice
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, created_by) values (:'q1', :'ta', 'Villa', :'alice'), (:'q2', :'ta', 'Atelier', :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price) values
  (:'ta', :'q1', 1, 'Dalle béton', 'm3', 10, 90000), (:'ta', :'q1', 2, 'Fouilles', 'm3', 20, 4000), (:'ta', :'q2', 1, 'Hangar', 'u', 1, 500000);
update public.quotes set status = 'accepted' where id in (:'q1', :'q2');
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p1', :'ta', :'q1', 'Villa', :'alice'), (:'p2', :'ta', :'q2', 'Atelier', :'alice');
reset role;
select i.id as i1 from public.quote_items i where i.quote_id = :'q1' and i.position = 1 \gset
select i.id as i2 from public.quote_items i where i.quote_id = :'q1' and i.position = 2 \gset
select i.id as i3 from public.quote_items i where i.quote_id = :'q2' and i.position = 1 \gset

-- ---------------------------------------------------------------------
-- 1. Notes, dates, quantités
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.ok((select qty_purchased = 0 and qty_used = 0 and note is null and done_on is null and phase_id is null from public.item_progress where item_id = :'i1'),
               'valeurs par défaut : rien d''acheté ni d''utilisé, ni note, ni date, ni phase');
select test.affects(format($$update public.item_progress set note = 'Coulée lundi', qty_purchased = 12.5, qty_used = 4 where item_id = %L$$, :'i1'), 1, 'note et quantités enregistrées');
select test.throws(format($$update public.item_progress set qty_used = -1 where item_id = %L$$, :'i1'), 'quantité utilisée négative refusée', 'check');
select test.throws(format($$update public.item_progress set qty_purchased = -0.5 where item_id = %L$$, :'i1'), 'quantité achetée négative refusée', 'check');
select test.throws(format($$update public.item_progress set note = repeat('x', 501) where item_id = %L$$, :'i1'), 'note de plus de 500 caractères refusée', 'check');
select test.throws(format($$update public.item_progress set done_on = date '1999-01-01' where item_id = %L$$, :'i1'), 'date antérieure à 2000 refusée', 'check');

-- Date de réalisation automatique
select test.affects(format($$update public.item_progress set pct = 100 where item_id = %L$$, :'i1'), 1, 'ligne terminée');
select test.ok((select done_on = current_date from public.item_progress where item_id = :'i1'), 'la date de réalisation se pose à 100 %');
select test.affects(format($$update public.item_progress set pct = 60 where item_id = %L$$, :'i1'), 1, 'ligne rouverte');
select test.ok((select done_on is null from public.item_progress where item_id = :'i1'), 'la date s''efface quand on repasse sous 100 %');
select test.affects(format($$update public.item_progress set pct = 100, done_on = current_date - 3 where item_id = %L$$, :'i1'), 1, 'terminée avec une date saisie');
select test.ok((select done_on = current_date - 3 from public.item_progress where item_id = :'i1'), 'une date saisie à la main est respectée');
select test.affects(format($$update public.item_progress set pct = 0 where item_id = %L$$, :'i1'), 1, 'remise à zéro');
reset role;

-- ---------------------------------------------------------------------
-- 2. Phases
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.project_phases (id, tenant_id, project_id, name, position) values (:'ph1', :'ta', :'p1', 'Fondations', 1), (:'ph2', :'ta', :'p1', 'Élévation', 2), (:'ph3', :'ta', :'p2', 'Autre chantier', 1);
select test.throws(format($$insert into public.project_phases (tenant_id, project_id, name) values (%L, %L, '  fondations ')$$, :'ta', :'p1'), 'nom de phase en double refusé (casse et espaces ignorés)', 'project_phases_name_idx');
select test.ok((select count(*) = 1 from public.project_phases where project_id = :'p2'), 'le même nom reste possible dans un autre chantier ou un autre nom');
select test.throws(format($$insert into public.project_phases (tenant_id, project_id, name) values (%L, %L, '   ')$$, :'ta', :'p1'), 'nom de phase vide refusé', 'check');
select test.throws(format($$insert into public.project_phases (tenant_id, project_id, name) values (%L, %L, repeat('x', 81))$$, :'ta', :'p1'), 'nom de phase trop long refusé', 'check');
select test.throws(format($$insert into public.project_phases (tenant_id, project_id, name) values (%L, %L, 'Vol')$$, :'tb', :'p1'), 'phase dans un autre tenant refusée', 'row-level security');
select test.affects(format($$update public.item_progress set phase_id = %L where item_id = %L$$, :'ph1', :'i1'), 1, 'une ligne est rangée dans une phase');
select test.throws(format($$update public.item_progress set phase_id = %L where item_id = %L$$, :'ph3', :'i1'), 'une ligne ne peut pas viser la phase d''un autre chantier', 'foreign key');
select test.affects(format($$update public.project_phases set name = 'Gros œuvre' where id = %L$$, :'ph1'), 1, 'phase renommée');
select test.throws(format($$update public.project_phases set project_id = %L where id = %L$$, :'p2', :'ph1'), 'project_id d''une phase non modifiable', 'permission denied');
select test.affects(format($$delete from public.project_phases where id = %L$$, :'ph1'), 1, 'phase supprimée');
select test.ok((select phase_id is null from public.item_progress where item_id = :'i1'), 'la ligne survit, elle redevient « sans phase »');
select test.ok((select count(*) = 2 from public.item_progress where project_id = :'p1'), 'aucune ligne d''avancement perdue');
reset role;

-- ---------------------------------------------------------------------
-- 3. Étapes d'une ligne
-- ---------------------------------------------------------------------
select test.login(:'alice');
-- Sans étape : le % se règle à la main
select test.affects(format($$update public.item_progress set pct = 40 where item_id = %L$$, :'i2'), 1, 'sans étape : avancement manuel');
select test.ok((select count(*) = 1 from public.item_progress where item_id = :'i2' and pct = 40), 'le % saisi est conservé');

insert into public.progress_steps (id, tenant_id, project_id, item_id, label, position) values
  ('b1111111-1111-4111-8111-111111111111', :'ta', :'p1', :'i1', 'Coffrage', 1),
  ('b2222222-2222-4222-8222-222222222222', :'ta', :'p1', :'i1', 'Ferraillage', 2),
  ('b3333333-3333-4333-8333-333333333333', :'ta', :'p1', :'i1', 'Coulage', 3);
select test.ok((select pct = 0 from public.item_progress where item_id = :'i1'), '3 étapes non cochées : 0 %');
update public.progress_steps set done = true where id = 'b1111111-1111-4111-8111-111111111111';
select test.ok((select pct = 33.33 from public.item_progress where item_id = :'i1'), '1 étape sur 3 : 33,33 %');
update public.progress_steps set done = true where id = 'b2222222-2222-4222-8222-222222222222';
select test.ok((select pct = 66.67 from public.item_progress where item_id = :'i1'), '2 étapes sur 3 : 66,67 %');
update public.progress_steps set done = true where id = 'b3333333-3333-4333-8333-333333333333';
select test.ok((select pct = 100 and done_on = current_date from public.item_progress where item_id = :'i1'), '3 sur 3 : 100 % et date de réalisation posée');
insert into public.progress_steps (tenant_id, project_id, item_id, label, position) values (:'ta', :'p1', :'i1', 'Décoffrage', 4);
select test.ok((select pct = 75 and done_on is null from public.item_progress where item_id = :'i1'), 'une étape ajoutée fait baisser le % (75 %) et efface la date');
delete from public.progress_steps where label = 'Décoffrage';
select test.ok((select pct = 100 from public.item_progress where item_id = :'i1'), 'supprimer l''étape non cochée remonte à 100 %');
update public.progress_steps set done = false where id = 'b3333333-3333-4333-8333-333333333333';
select test.ok((select pct = 66.67 from public.item_progress where item_id = :'i1'), 'décocher une étape redescend');
select test.throws(format($$update public.item_progress set pct = 10 where item_id = %L$$, :'i1'), 'avec des étapes, le % ne se règle pas à la main', 'pct_from_steps');
select test.affects(format($$update public.item_progress set note = 'OK', qty_used = 1 where item_id = %L$$, :'i1'), 1, 'mais note et quantités restent modifiables');
delete from public.progress_steps where item_id = :'i1';
select test.ok((select pct = 66.67 from public.item_progress where item_id = :'i1'), 'toutes les étapes supprimées : le dernier % est conservé');
select test.affects(format($$update public.item_progress set pct = 10 where item_id = %L$$, :'i1'), 1, 'plus d''étape : réglage manuel de nouveau possible');

-- Contrôles de forme
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, '  ')$$, :'ta', :'p1', :'i1'), 'étape sans libellé refusée', 'check');
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, repeat('x', 121))$$, :'ta', :'p1', :'i1'), 'libellé de plus de 120 caractères refusé', 'check');
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, 'Mauvais chantier')$$, :'ta', :'p2', :'i1'), 'étape rattachée à une ligne d''un autre chantier refusée (FK composite)', 'foreign key');
select test.throws(format($$update public.progress_steps set item_id = %L$$, :'i2'), 'item_id d''une étape non modifiable', 'permission denied');
-- Plafond de 30 étapes par ligne
insert into public.progress_steps (tenant_id, project_id, item_id, label, position) select :'ta', :'p1', :'i2', 'Étape ' || g, g from generate_series(1, 30) g;
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, 'Une de trop')$$, :'ta', :'p1', :'i2'), '31e étape refusée', 'too_many_steps');
reset role;

-- ---------------------------------------------------------------------
-- 4. Accès : lecteur, autre entreprise, anonyme
-- ---------------------------------------------------------------------
select test.login(:'carol');
select test.ok((select count(*) > 0 from public.progress_steps) and (select count(*) = 1 from public.project_phases where project_id = :'p1'), 'une lectrice voit étapes et phases');
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, 'x')$$, :'ta', :'p1', :'i1'), 'une lectrice ne crée pas d''étape', 'row-level security');
select test.affects($$update public.progress_steps set done = true$$, 0, 'une lectrice ne coche pas d''étape');
select test.affects($$delete from public.progress_steps$$, 0, 'une lectrice ne supprime pas d''étape');
select test.throws(format($$insert into public.project_phases (tenant_id, project_id, name) values (%L, %L, 'x')$$, :'ta', :'p1'), 'une lectrice ne crée pas de phase', 'row-level security');
select test.affects($$update public.item_progress set qty_used = 99$$, 0, 'une lectrice ne modifie pas les quantités');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.progress_steps) = 0 and (select count(*) from public.project_phases) = 0, 'Bob ne voit ni étapes ni phases d''Alice');
select test.affects($$update public.progress_steps set done = true$$, 0, 'Bob ne coche pas les étapes d''Alice');
select test.affects($$delete from public.project_phases$$, 0, 'Bob ne supprime pas les phases d''Alice');
select test.throws(format($$insert into public.progress_steps (tenant_id, project_id, item_id, label) values (%L, %L, %L, 'Intrus')$$, :'tb', :'p1', :'i1'), 'Bob ne peut pas viser la ligne d''Alice (FK composite)', 'foreign key');
reset role;

select test.anon();
select test.throws('select * from public.progress_steps', 'anon : aucun accès aux étapes', 'permission denied');
select test.throws('select * from public.project_phases', 'anon : aucun accès aux phases', 'permission denied');
reset role;

-- ---------------------------------------------------------------------
-- 5. Raccourcis de % du chantier
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.ok((select quick_pcts is null from public.projects where id = :'p1'), 'par défaut : aucun raccourci personnalisé (0/25/50/75/100 côté application)');
select test.affects(format($$update public.projects set quick_pcts = '{10,30,60,90}' where id = %L$$, :'p1'), 1, 'raccourcis personnalisés enregistrés');
select test.ok((select quick_pcts = '{10,30,60,90}'::numeric[] from public.projects where id = :'p1'), 'lus tels quels');
select test.throws(format($$update public.projects set quick_pcts = '{}' where id = %L$$, :'p1'), 'liste vide refusée', 'invalid_quick_pcts');
select test.throws(format($$update public.projects set quick_pcts = '{10,101}' where id = %L$$, :'p1'), 'raccourci > 100 refusé', 'invalid_quick_pcts');
select test.throws(format($$update public.projects set quick_pcts = '{-1,50}' where id = %L$$, :'p1'), 'raccourci négatif refusé', 'invalid_quick_pcts');
select test.throws(format($$update public.projects set quick_pcts = '{1,2,3,4,5,6,7,8,9}' where id = %L$$, :'p1'), 'plus de 8 raccourcis refusé', 'invalid_quick_pcts');
select test.throws(format($$update public.projects set quick_pcts = array[10, null]::numeric[] where id = %L$$, :'p1'), 'valeur nulle refusée', 'invalid_quick_pcts');
select test.affects(format($$update public.projects set quick_pcts = null where id = %L$$, :'p1'), 1, 'retour aux raccourcis par défaut');
reset role;

-- ---------------------------------------------------------------------
-- 6. Suppression du chantier : tout part avec lui, une seule trace d'audit
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.project_phases (tenant_id, project_id, name) values (:'ta', :'p1', 'À supprimer');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 1, 'le chantier est supprimé');
reset role;
select test.ok(not exists (select 1 from public.progress_steps where project_id = :'p1') and not exists (select 1 from public.project_phases where project_id = :'p1'),
               'étapes et phases supprimées avec le chantier');
select test.ok((select count(*) = 1 from public.audit_log where action = 'projects.delete' and entity_id = :'p1'), 'une seule trace d''audit');

select '=== TESTS 0012 : PASSÉS ===' as result;
rollback;
