-- =====================================================================
--  Tests de la migration 0005 : taux de main d'œuvre, modèles de devis, sous-détail de prix
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/templates_labor.sql
--  Exécuté dans une transaction annulée à la fin (ROLLBACK).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set q1    '11111111-1111-4111-8111-111111111111'
\set q2    '22222222-2222-4222-8222-222222222222'
\set t1    '44444444-4444-4444-8444-444444444444'
\set t2    '55555555-5555-4555-8555-555555555555'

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

-- ---------------------------------------------------------------------
-- 1. Taux de main d'œuvre
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.labor_rates (tenant_id, trade, unit, rate) values (:'ta', 'Maçon', 'j', 7000), (:'ta', 'Maçon', 'h', 1000);
select test.ok((select count(*) from public.labor_rates) = 2, 'Alice crée et lit ses taux');
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, ' maçon ', 'j', 1)$$, :'ta'),
                   'même métier + même unité (casse ignorée) refusé', 'labor_rates_dedupe');
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, 'Peintre', 'x', 1)$$, :'ta'),
                   'unité autre que h/j refusée', 'check');
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, 'Peintre', 'j', -1)$$, :'ta'),
                   'taux négatif refusé', 'check');
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, 'Espion', 'j', 1)$$, :'tb'),
                   'insertion dans le tenant d''un autre refusée', 'row-level security');
select test.affects($$update public.labor_rates set rate = 7500 where trade = 'Maçon' and unit = 'j'$$, 1, 'Alice modifie un taux');
select test.throws($$update public.labor_rates set tenant_id = gen_random_uuid()$$, 'tenant_id d''un taux non modifiable', 'permission denied');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.labor_rates) = 0, 'Bob ne voit pas les taux d''Alice');
select test.affects($$update public.labor_rates set rate = 1$$, 0, 'Bob ne modifie pas les taux d''Alice');
select test.affects($$delete from public.labor_rates$$, 0, 'Bob ne supprime pas les taux d''Alice');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.labor_rates) = 2, 'une lectrice voit les taux de son entreprise');
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, 'Plombier', 'j', 1)$$, :'ta'),
                   'une lectrice ne crée pas de taux', 'row-level security');
reset role;

select test.anon();
select test.throws('select * from public.labor_rates', 'anon : aucun accès aux taux', 'permission denied');
reset role;

-- Plafond de 200 taux par entreprise
select test.login(:'alice');
insert into public.labor_rates (tenant_id, trade, unit, rate) select :'ta', 'Métier ' || g, 'j', 1 from generate_series(1, 198) g;
select test.throws(format($$insert into public.labor_rates (tenant_id, trade, unit, rate) values (%L, 'De trop', 'j', 1)$$, :'ta'),
                   'plafond de 200 taux par entreprise', 'row_cap_reached');
delete from public.labor_rates where trade like 'Métier %';
reset role;

-- ---------------------------------------------------------------------
-- 2. Sous-détail d'une ligne
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, discount_pct, notes, created_by)
  values (:'q1', :'ta', 'Villa R+1', 18, 0, 'Acompte 40 %', :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown) values
  (:'ta', :'q1', 1, 'Maçonnerie en agglos de 15', 'm2', 10, 5000,
   '{"v":1,"fg_pct":10,"margin_pct":15,"components":[{"kind":"material","label":"Agglos","unit":"u","qty":12,"cost":250},{"kind":"labor","label":"Maçon","unit":"j","qty":0.25,"cost":7500}]}'),
  (:'ta', :'q1', 2, 'Fouilles', 'm3', 2, 4000, null);
select test.ok((select subtotal = 58000 from public.quotes where id = :'q1'),
               'le total ne dépend que de qty × prix unitaire (le sous-détail n''y entre pas)');
select test.throws(format($$update public.quote_items set breakdown = '[]' where quote_id = %L$$, :'q1'),
                   'un sous-détail doit être un objet', 'check');
select test.throws(format($$update public.quote_items set breakdown = '{"components":"x"}' where quote_id = %L$$, :'q1'),
                   'components doit être un tableau', 'check');
select test.throws(format($$update public.quote_items set breakdown = (select jsonb_build_object('components', jsonb_agg(jsonb_build_object('label', g))) from generate_series(1, 41) g) where quote_id = %L$$, :'q1'),
                   'plus de 40 composants refusé', 'check');
select test.throws(format($$update public.quote_items set breakdown = jsonb_build_object('components', '[]'::jsonb, 'x', repeat('a', 20000)) where quote_id = %L$$, :'q1'),
                   'sous-détail de plus de 16 Ko refusé', 'check');

-- Duplication : le sous-détail suit
select public.duplicate_quote(:'q1', :'q2') as dup \gset
select test.ok((select breakdown -> 'components' -> 1 ->> 'label' = 'Maçon' from public.quote_items where quote_id = :'q2' and position = 1),
               'duplicate_quote reprend le sous-détail');
select test.ok((select breakdown is null from public.quote_items where quote_id = :'q2' and position = 2), 'ligne sans sous-détail : reste sans');

-- Un devis accepté verrouille aussi le sous-détail
update public.quotes set status = 'accepted' where id = :'q1';
select test.throws(format($$update public.quote_items set breakdown = '{"components":[]}' where quote_id = %L$$, :'q1'),
                   'sous-détail d''un devis accepté verrouillé', 'quote_locked');
reset role;

-- ---------------------------------------------------------------------
-- 3. Modèles de devis
-- ---------------------------------------------------------------------
select test.login(:'alice');
select public.save_quote_as_template(:'q1', '  Maison R+1  ', 'Gros œuvre', :'t1') as tpl \gset
select test.ok(:'tpl' = :'t1', 'save_quote_as_template renvoie l''identifiant demandé');
select test.ok((select name = 'Maison R+1' and trade = 'Gros œuvre' and notes = 'Acompte 40 %' from public.quote_templates where id = :'t1'),
               'nom nettoyé, métier et conditions repris');
select test.ok((select count(*) from public.quote_template_items where template_id = :'t1') = 2, 'les 2 lignes sont copiées');
select test.ok((select breakdown ->> 'margin_pct' = '15' from public.quote_template_items where template_id = :'t1' and position = 1),
               'le sous-détail est copié dans le modèle');
select test.throws(format($$select public.save_quote_as_template(%L, 'maison r+1')$$, :'q1'),
                   'nom de modèle déjà pris (casse ignorée)', 'quote_templates_dedupe');
select test.throws(format($$select public.save_quote_as_template(%L, '   ')$$, :'q1'), 'nom vide refusé', 'invalid_name');
select test.throws(format($$select public.save_quote_as_template(%L, 'Fantôme')$$, gen_random_uuid()), 'devis inexistant', 'quote_not_found');
select test.affects(format($$update public.quote_templates set name = 'Maison R+2' where id = %L$$, :'t1'), 1, 'Alice renomme son modèle');
select test.throws($$update public.quote_templates set tenant_id = gen_random_uuid()$$, 'tenant_id d''un modèle non modifiable', 'permission denied');
reset role;

select test.login(:'bob');
select test.throws(format($$select public.save_quote_as_template(%L, 'Vol')$$, :'q1'), 'Bob ne peut pas copier le devis d''Alice', 'quote_not_found');
select test.ok((select count(*) from public.quote_templates) = 0 and (select count(*) from public.quote_template_items) = 0,
               'Bob ne voit ni modèles ni lignes de modèles d''Alice');
select test.throws(format($$insert into public.quote_template_items (tenant_id, template_id, label) values (%L, %L, 'x')$$, :'tb', :'t1'),
                   'une ligne de modèle ne peut pas viser le modèle d''un autre tenant', 'foreign key');
select test.affects($$delete from public.quote_templates$$, 0, 'Bob ne supprime pas les modèles d''Alice');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.quote_templates) = 1, 'une lectrice voit les modèles');
select test.throws(format($$select public.save_quote_as_template(%L, 'Lecture seule')$$, :'q1'), 'une lectrice ne crée pas de modèle', 'row-level security');
reset role;

select test.anon();
select test.throws('select * from public.quote_templates', 'anon : aucun accès aux modèles', 'permission denied');
select test.throws('select * from public.quote_template_items', 'anon : aucun accès aux lignes de modèles', 'permission denied');
select test.throws(format($$select public.save_quote_as_template(%L, 'x')$$, :'q1'), 'anon ne peut pas exécuter la RPC', 'permission denied');
reset role;

-- Suppression d'un modèle : ses lignes disparaissent avec lui
select test.login(:'alice');
select test.affects(format($$delete from public.quote_templates where id = %L$$, :'t1'), 1, 'Alice supprime son modèle');
select test.ok((select count(*) from public.quote_template_items) = 0, 'les lignes du modèle sont supprimées en cascade');
reset role;

rollback;
\echo
\echo '=== TESTS 0005 : PASSÉS ==='
