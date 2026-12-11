-- =====================================================================
--  Tests de la migration 0013 : lots d'un devis (quote_sections), numérotation, duplication, modèles
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/sections.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set qb '33333333-3333-4333-8333-333333333333'
\set s1 'a1111111-1111-4111-8111-111111111111'
\set s2 'a2222222-2222-4222-8222-222222222222'
\set sb 'a3333333-3333-4333-8333-333333333333'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob'); select public.create_tenant('Bob BTP') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer');

-- ---------------------------------------------------------------------
-- 1. Lots et lignes
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, created_by) values (:'q1', :'ta', 'Duplex', :'alice');
select test.ok((select numbering = 'flat' from public.quotes where id = :'q1'), 'numérotation par défaut : 1, 2, 3');
select test.affects(format($$update public.quotes set numbering = 'roman' where id = %L$$, :'q1'), 1, 'style de numérotation modifiable');
select test.throws(format($$update public.quotes set numbering = 'abc' where id = %L$$, :'q1'), 'style de numérotation inconnu refusé', 'check');
insert into public.quote_sections (id, tenant_id, quote_id, title, position) values
  (:'s1', :'ta', :'q1', 'Terrassements', 1), (:'s2', :'ta', :'q1', 'Fondations', 2);
select test.throws(format($$insert into public.quote_sections (tenant_id, quote_id, title) values (%L, %L, '   ')$$, :'ta', :'q1'), 'titre de lot vide refusé', 'check');
select test.throws(format($$insert into public.quote_sections (tenant_id, quote_id, title) values (%L, %L, repeat('x', 161))$$, :'ta', :'q1'), 'titre de lot trop long refusé', 'check');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, section_id) values
  (:'ta', :'q1', 1, 'Fouilles', 'm3', 20, 4000, :'s1'),
  (:'ta', :'q1', 2, 'Béton de propreté', 'm3', 5, 90000, :'s2'),
  (:'ta', :'q1', 3, 'Divers', 'u', 1, 10000, null);
select test.ok((select subtotal = 540000 from public.quotes where id = :'q1'), 'les lots ne changent pas le total du devis (80 000 + 450 000 + 10 000)');
select test.ok((select count(*) = 2 from public.quote_items where section_id is not null and quote_id = :'q1'), 'deux lignes rattachées à un lot, une sans lot');

-- Une ligne ne peut pas pointer vers le lot d'un autre devis
insert into public.quotes (id, tenant_id, title, created_by) values (:'q2', :'ta', 'Autre devis', :'alice');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, position, label, section_id) values (%L, %L, 1, 'X', %L)$$, :'ta', :'q2', :'s1'),
                   'une ligne ne peut pas viser le lot d''un autre devis', 'quote_items_section_fkey');
select test.throws(format($$update public.quote_sections set quote_id = %L where id = %L$$, :'q2', :'s1'), 'le quote_id d''un lot n''est pas modifiable', 'permission denied');
select test.throws(format($$update public.quote_sections set tenant_id = %L where id = %L$$, :'tb', :'s1'), 'le tenant_id d''un lot n''est pas modifiable', 'permission denied');

-- Renommer, réordonner
select test.affects(format($$update public.quote_sections set title = 'Terrassements généraux', position = 3 where id = %L$$, :'s1'), 1, 'lot renommé et déplacé');

-- Supprimer un lot : ses lignes restent, sans lot
select test.affects(format($$delete from public.quote_sections where id = %L$$, :'s2'), 1, 'lot supprimé');
select test.ok((select count(*) = 3 and count(*) filter (where section_id is null) = 2 from public.quote_items where quote_id = :'q1'),
               'les lignes du lot supprimé sont conservées, redevenues sans lot');
select test.ok((select subtotal = 540000 from public.quotes where id = :'q1'), 'le total n''a pas bougé');
reset role;

-- ---------------------------------------------------------------------
-- 2. Cloisonnement et rôles
-- ---------------------------------------------------------------------
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.quote_sections), 'Bob ne voit aucun lot d''Alice');
select test.throws(format($$insert into public.quote_sections (tenant_id, quote_id, title) values (%L, %L, 'Intrus')$$, :'ta', :'q1'), 'Bob ne peut pas créer de lot chez Alice', 'row-level security');
select test.affects(format($$update public.quote_sections set title = 'Piraté' where id = %L$$, :'s1'), 0, 'Bob ne peut pas renommer un lot d''Alice');
select test.affects(format($$delete from public.quote_sections where id = %L$$, :'s1'), 0, 'Bob ne peut pas supprimer un lot d''Alice');
reset role;

select test.login(:'carol');
select test.ok((select count(*) = 1 from public.quote_sections), 'un lecteur voit les lots');
select test.throws(format($$insert into public.quote_sections (tenant_id, quote_id, title) values (%L, %L, 'Lot lecteur')$$, :'ta', :'q1'), 'un lecteur ne peut pas créer de lot', 'row-level security');
select test.affects(format($$update public.quote_sections set title = 'Lecteur' where id = %L$$, :'s1'), 0, 'un lecteur ne peut pas modifier un lot');
select test.affects(format($$delete from public.quote_sections where id = %L$$, :'s1'), 0, 'un lecteur ne peut pas supprimer un lot');
reset role;

select test.anon();
select test.throws($$select * from public.quote_sections$$, 'anon ne lit pas les lots', 'permission denied');
reset role;

-- ---------------------------------------------------------------------
-- 3. Duplication : les lots et leurs lignes sont recopiés avec de nouveaux identifiants
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quote_sections (id, tenant_id, quote_id, title, position) values (:'s2', :'ta', :'q1', 'Gros œuvre', 4);
update public.quote_items set section_id = :'s2' where quote_id = :'q1' and position = 2;
update public.quotes set numbering = 'hundreds' where id = :'q1';
select public.duplicate_quote(:'q1', :'qb', 'Duplex (copie)') as dup \gset
select test.ok((select numbering = 'hundreds' from public.quotes where id = :'qb'), 'la copie garde le style de numérotation');
select test.ok((select count(*) = 2 from public.quote_sections where quote_id = :'qb'), 'les deux lots sont recopiés');
select test.ok(not exists (select 1 from public.quote_sections where quote_id = :'qb' and id in (:'s1', :'s2')), 'la copie a de nouveaux identifiants de lot');
select test.ok((select count(*) = 1 from public.quote_items i join public.quote_sections s on s.id = i.section_id
                 where i.quote_id = :'qb' and s.quote_id = :'qb' and s.title = 'Gros œuvre' and i.label = 'Béton de propreté'),
               'la ligne reste dans son lot, sur la copie');
select test.ok((select subtotal = 540000 from public.quotes where id = :'qb'), 'même total sur la copie');
select test.ok((select count(*) = 1 from public.quote_sections where quote_id = :'q1' and title = 'Gros œuvre'), 'l''original est intact');

-- ---------------------------------------------------------------------
-- 4. Modèle enregistré depuis un devis : le titre du lot suit chaque ligne
-- ---------------------------------------------------------------------
select public.save_quote_as_template(:'q1', 'Duplex type', 'maçonnerie') as tpl \gset
select test.ok((select count(*) = 3 and count(*) filter (where section = 'Gros œuvre') = 1 and count(*) filter (where section = 'Terrassements généraux') = 1 and count(*) filter (where section is null) = 1
                  from public.quote_template_items where template_id = :'tpl'),
               'le modèle garde le lot de chaque ligne');
select test.throws(format($$update public.quote_template_items set section = repeat('x', 161) where template_id = %L$$, :'tpl'), 'lot de modèle trop long refusé', 'check');

-- ---------------------------------------------------------------------
-- 5. Devis accepté : lots figés
-- ---------------------------------------------------------------------
update public.quotes set status = 'accepted' where id = :'q1';
select test.throws(format($$insert into public.quote_sections (tenant_id, quote_id, title) values (%L, %L, 'Tard')$$, :'ta', :'q1'), 'pas de nouveau lot sur un devis accepté', 'quote_locked');
select test.throws(format($$update public.quote_sections set title = 'Modifié' where id = %L$$, :'s2'), 'pas de renommage sur un devis accepté', 'quote_locked');
select test.throws(format($$delete from public.quote_sections where id = %L$$, :'s2'), 'pas de suppression de lot sur un devis accepté', 'quote_locked');
select test.throws(format($$update public.quote_items set section_id = null where quote_id = %L$$, :'q1'), 'pas de déplacement de ligne sur un devis accepté', 'quote_locked');
-- Le style d'impression, lui, reste modifiable (n'altère aucun montant)
select test.affects(format($$update public.quotes set numbering = 'flat' where id = %L$$, :'q1'), 1, 'le style de numérotation reste modifiable après acceptation');
-- La suppression d'un devis supprime ses lots (cascade)
select test.ok((select count(*) = 2 from public.quote_sections where quote_id = :'q1'), 'deux lots avant suppression');
update public.quotes set status = 'draft' where id = :'q1';
select test.affects(format($$delete from public.quotes where id = %L$$, :'q1'), 1, 'devis supprimé');
select test.ok(not exists (select 1 from public.quote_sections where quote_id = :'q1'), 'ses lots sont supprimés avec lui');
reset role;

select '=== TESTS 0013 : PASSÉS ===' as result;
rollback;
