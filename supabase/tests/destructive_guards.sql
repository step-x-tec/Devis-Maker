-- =====================================================================
--  Tests de la migration 0011 : suppressions irréversibles
--  Rôles : alice = propriétaire, dan = administrateur, mia = membre, vic = lecteur, bob = autre entreprise.
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/destructive_guards.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set dan   '00000000-0000-0000-0000-00000000000d'
\set mia   '00000000-0000-0000-0000-00000000000e'
\set q1 '11111111-1111-4111-8111-111111111111'
\set i1 'a1111111-1111-4111-8111-111111111111'
\set p1 '44444444-4444-4444-8444-444444444444'
\set p2 '55555555-5555-4555-8555-555555555555'
\set e1 '77777777-7777-4777-8777-777777777777'
\set e2 '88888888-8888-4888-8888-888888888888'
\set pay1 'c1111111-1111-4111-8111-111111111111'
\set pay2 'c2222222-2222-4222-8222-222222222222'
\set pay3 'c3333333-3333-4333-8333-333333333333'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test'), (:'dan', 'dan@test'), (:'mia', 'mia@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'enterprise' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values
  (:'ta', :'vic', 'viewer'), (:'ta', :'dan', 'admin'), (:'ta', :'mia', 'member');

-- Devis accepté, facture émise, 3 encaissements, chantier avec dépenses
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q1', :'ta', 'Villa', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000);
update public.quotes set status = 'accepted' where id = :'q1';
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'i1', :'ta', :'q1', 'Acompte', 1, 'percent', 50, :'alice');
update public.invoices set status = 'issued' where id = :'i1';
insert into public.payments (id, tenant_id, invoice_id, method, amount, created_by) values
  (:'pay1', :'ta', :'i1', 'cash', 1000, :'alice'), (:'pay2', :'ta', :'i1', 'cash', 2000, :'alice'), (:'pay3', :'ta', :'i1', 'cash', 3000, :'alice');
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p1', :'ta', :'q1', 'Villa', :'alice');
insert into public.project_expenses (id, tenant_id, project_id, kind, label, amount, created_by) values
  (:'e1', :'ta', :'p1', 'material', 'Ciment', 50000, :'alice'), (:'e2', :'ta', :'p1', 'labor', 'Maçon', 20000, :'alice');
reset role;

-- ---------------------------------------------------------------------
-- 1. Encaissements : propriétaire et admin seulement
-- ---------------------------------------------------------------------
select test.login(:'mia');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay1'), 0, 'membre : ne supprime pas un encaissement');
reset role;
select test.login(:'vic');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay1'), 0, 'lecteur : ne supprime pas un encaissement');
reset role;
select test.login(:'bob');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay1'), 0, 'autre entreprise : ne supprime pas un encaissement');
reset role;
select test.ok((select count(*) = 3 from public.payments where invoice_id = :'i1'), 'les 3 encaissements sont intacts');

select test.login(:'dan');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay1'), 1, 'admin : supprime un encaissement');
reset role;
select test.login(:'alice');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay2'), 1, 'propriétaire : supprime un encaissement');
reset role;
select test.ok((select paid = 3000 from public.invoices where id = :'i1'), 'le total encaissé suit les suppressions (trigger)');
select test.ok((select count(*) = 2 from public.audit_log where action = 'payments.delete' and tenant_id = :'ta'), 'chaque suppression d''encaissement est tracée');

-- Entreprise suspendue : même le propriétaire ne supprime plus
update public.tenants set suspended_at = now() where id = :'ta';
select test.login(:'alice');
select test.affects(format($$delete from public.payments where id = %L$$, :'pay3'), 0, 'entreprise suspendue : suppression refusée même au propriétaire');
reset role;
update public.tenants set suspended_at = null where id = :'ta';

-- ---------------------------------------------------------------------
-- 2. Chantiers : propriétaire et admin seulement
-- ---------------------------------------------------------------------
select test.login(:'mia');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 0, 'membre : ne supprime pas un chantier');
-- … mais un membre peut toujours corriger une dépense saisie par erreur
select test.affects(format($$delete from public.project_expenses where id = %L$$, :'e2'), 1, 'membre : supprime une dépense');
reset role;
select test.login(:'vic');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 0, 'lecteur : ne supprime pas un chantier');
reset role;
select test.login(:'bob');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 0, 'autre entreprise : ne supprime pas un chantier');
reset role;
select test.ok(exists (select 1 from public.projects where id = :'p1') and exists (select 1 from public.project_expenses where id = :'e1'),
               'chantier et dépenses intacts');
select test.ok((select count(*) = 1 from public.audit_log where action = 'project_expenses.delete' and entity_id = :'e2'),
               'suppression directe d''une dépense : tracée');

select test.login(:'dan');
select test.affects(format($$delete from public.projects where id = %L$$, :'p1'), 1, 'admin : supprime un chantier');
reset role;
select test.ok(not exists (select 1 from public.project_expenses where project_id = :'p1')
           and not exists (select 1 from public.item_progress where project_id = :'p1'),
               'les dépenses et l''avancement partent avec le chantier');
select test.ok((select count(*) = 1 from public.audit_log where action = 'projects.delete' and entity_id = :'p1'),
               'suppression du chantier : une trace');
select test.ok((select count(*) = 0 from public.audit_log where action = 'project_expenses.delete' and entity_id = :'e1'),
               'la cascade n''écrit pas une trace par dépense (bruit)');
select test.ok((select count(*) = 0 from public.audit_log where action = 'item_progress.delete'), 'ni pour l''avancement');

-- Le propriétaire peut aussi (nouveau chantier, supprimé par alice)
select test.login(:'alice');
insert into public.projects (id, tenant_id, quote_id, name, created_by) values (:'p2', :'ta', :'q1', 'Villa bis', :'alice');
select test.affects(format($$delete from public.projects where id = %L$$, :'p2'), 1, 'propriétaire : supprime un chantier');
reset role;

-- ---------------------------------------------------------------------
-- 3. Autres suppressions : tracées (catalogue, main-d'œuvre, modèles, glossaire)
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.catalog_items (tenant_id, label, unit, unit_price) values (:'ta', 'Sable', 'm3', 15000);
insert into public.tenant_glossary (tenant_id, source, target) values (:'ta', 'dalle', 'slab');
insert into public.labor_rates (tenant_id, trade, unit, rate) values (:'ta', 'Maçon', 'j', 8000);
insert into public.quote_templates (tenant_id, name) values (:'ta', 'Salle de bain');
select test.affects($$delete from public.catalog_items where label = 'Sable'$$, 1, 'article du catalogue supprimé');
select test.affects($$delete from public.tenant_glossary where source = 'dalle'$$, 1, 'terme du glossaire supprimé');
select test.affects($$delete from public.labor_rates where trade = 'Maçon'$$, 1, 'taux de main-d''œuvre supprimé');
select test.affects($$delete from public.quote_templates where name = 'Salle de bain'$$, 1, 'modèle supprimé');
reset role;
select test.ok((select array_agg(action order by action) from public.audit_log
                 where tenant_id = :'ta' and action in ('catalog_items.delete', 'tenant_glossary.delete', 'labor_rates.delete', 'quote_templates.delete'))
               = array['catalog_items.delete', 'labor_rates.delete', 'quote_templates.delete', 'tenant_glossary.delete'],
               'une trace par suppression (catalogue, glossaire, main-d''œuvre, modèle)');
select test.ok(not exists (select 1 from public.audit_log where tenant_id = :'ta' and meta::text ~* 'Sable|Maçon|Salle'),
               'la trace ne contient que des identifiants, pas de données');

insert into public.catalog_items (tenant_id, label, unit, unit_price) values (:'tb', 'Gravier', 'm3', 9000);
-- Suppression de toute l'entreprise : pas de trace pour chaque ligne en cascade
delete from public.tenants where id = :'tb';
select test.ok(not exists (select 1 from public.audit_log where tenant_id = :'tb' and entity in ('projects', 'project_expenses', 'catalog_items', 'labor_rates', 'quote_templates', 'tenant_glossary')), 'suppression d''entreprise : pas de bruit d''audit sur ces tables');

select '=== TESTS 0011 : PASSÉS ===' as result;
rollback;
