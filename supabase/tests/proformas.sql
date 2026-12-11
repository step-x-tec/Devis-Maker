-- =====================================================================
--  Tests de la migration 0014 : factures pro forma (figées, numérotées, convertibles en facture)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/proformas.sql
--  Devis : 1 000 000 HT, TVA 18 % → TTC 1 180 000.
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set p1 'c1111111-1111-4111-8111-111111111111'
\set p2 'c2222222-2222-4222-8222-222222222222'
\set p3 'c3333333-3333-4333-8333-333333333333'
\set p4 'c4444444-4444-4444-8444-444444444444'
\set inv1 'd1111111-1111-4111-8111-111111111111'
\set s1 'a1111111-1111-4111-8111-111111111111'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob'); select public.create_tenant('Bob BTP') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer');

select test.login(:'alice');
insert into public.company_profiles (tenant_id, legal_name, payment_info) values (:'ta', 'Alice BTP SARL', 'Mobile Money 90 00 00 00');
insert into public.clients (id, tenant_id, name, phone) values ('e1111111-1111-4111-8111-111111111111', :'ta', 'M. Koné', '+225 01');
insert into public.quotes (id, tenant_id, title, client_id, created_by) values (:'q1', :'ta', 'Villa', 'e1111111-1111-4111-8111-111111111111', :'alice');
insert into public.quote_sections (id, tenant_id, quote_id, title, position) values (:'s1', :'ta', :'q1', 'Gros œuvre', 1);
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, section_id) values (:'ta', :'q1', 1, 'Maçonnerie', 'forfait', 1, 1000000, :'s1');
select test.ok((select total = 1180000 from public.quotes where id = :'q1'), 'devis de départ : 1 180 000 TTC');

-- ---------------------------------------------------------------------
-- 1. Brouillon : ce que le client peut et ne peut pas écrire
-- ---------------------------------------------------------------------
insert into public.proformas (id, tenant_id, quote_id, valid_until, notes, created_by) values (:'p1', :'ta', :'q1', current_date + 30, 'Valable 30 jours', :'alice');
select test.ok((select status = 'draft' and number is null and snapshot is null and total is null from public.proformas where id = :'p1'), 'une pro forma démarre en brouillon, sans numéro ni instantané');
select test.throws(format($$insert into public.proformas (tenant_id, quote_id, number, created_by) values (%L, %L, 'PF-2026-9999', %L)$$, :'ta', :'q1', :'alice'), 'le client ne peut pas écrire le numéro', 'permission denied');
select test.throws(format($$update public.proformas set total = 1 where id = %L$$, :'p1'), 'le client ne peut pas écrire le total', 'permission denied');
select test.throws(format($$update public.proformas set invoice_id = %L where id = %L$$, :'q1', :'p1'), 'le client ne peut pas écrire le lien de facture', 'permission denied');
select test.throws(format($$update public.proformas set status = 'void' where id = %L$$, :'p1'), 'un brouillon ne s''annule pas (on le supprime)', 'invalid_transition');
select test.throws(format($$update public.proformas set status = 'converted' where id = %L$$, :'p1'), 'un brouillon ne peut pas être « converti » à la main', 'invalid_transition');
select test.affects(format($$update public.proformas set notes = 'Valable 15 jours' where id = %L$$, :'p1'), 1, 'un brouillon se modifie');

-- Pro forma d'un devis sans ligne : refusée à l'émission
insert into public.quotes (id, tenant_id, title, created_by) values (:'q2', :'ta', 'Devis vide', :'alice');
insert into public.proformas (id, tenant_id, quote_id, created_by) values (:'p4', :'ta', :'q2', :'alice');
select test.throws(format($$update public.proformas set status = 'issued' where id = %L$$, :'p4'), 'devis sans ligne : pas de pro forma', 'nothing_to_issue');
select test.affects(format($$delete from public.proformas where id = %L$$, :'p4'), 1, 'un brouillon se supprime');

-- ---------------------------------------------------------------------
-- 2. Émission : numéro, instantané, gel
-- ---------------------------------------------------------------------
select test.affects(format($$update public.proformas set status = 'issued' where id = %L$$, :'p1'), 1, 'émission');
select test.ok((select number = 'PF-' || to_char(now(), 'YYYY') || '-0001' and issued_on = current_date and total = 1180000 from public.proformas where id = :'p1'), 'numéro PF-AAAA-0001, date du jour, total du devis');
select test.ok((select jsonb_array_length(snapshot->'items') = 1 and jsonb_array_length(snapshot->'sections') = 1
                       and (snapshot->'quote'->>'total')::numeric = 1180000 and snapshot->'quote'->>'number' is not null
                  from public.proformas where id = :'p1'), 'instantané : lignes, lots, totaux, numéro de devis');
select test.ok((select issuer->>'legal_name' = 'Alice BTP SARL' and recipient->>'name' = 'M. Koné' from public.proformas where id = :'p1'), 'émetteur et client figés');

-- Le devis change : la pro forma émise ne bouge pas
update public.quote_items set unit_price = 2000000 where quote_id = :'q1';
select test.ok((select total = 1180000 and (snapshot->'items'->0->>'unit_price')::numeric = 1000000 from public.proformas where id = :'p1'), 'modifier le devis ne change pas la pro forma émise');
update public.clients set name = 'M. Autre' where id = 'e1111111-1111-4111-8111-111111111111';
select test.ok((select recipient->>'name' = 'M. Koné' from public.proformas where id = :'p1'), 'modifier le client ne change pas la pro forma émise');

select test.throws(format($$update public.proformas set notes = 'x' where id = %L$$, :'p1'), 'pro forma émise : notes figées', 'proforma_frozen');
select test.throws(format($$update public.proformas set valid_until = current_date where id = %L$$, :'p1'), 'pro forma émise : validité figée', 'proforma_frozen');
select test.throws(format($$update public.proformas set status = 'draft' where id = %L$$, :'p1'), 'pas de retour au brouillon', 'invalid_transition');
select test.throws(format($$update public.proformas set status = 'converted' where id = %L$$, :'p1'), 'pas de conversion à la main', 'invalid_transition');
select test.affects(format($$delete from public.proformas where id = %L$$, :'p1'), 0, 'une pro forma émise ne se supprime pas (RLS)');

-- Deuxième pro forma sur le même devis : numéro suivant
update public.quote_items set unit_price = 1000000 where quote_id = :'q1';
insert into public.proformas (id, tenant_id, quote_id, created_by) values (:'p2', :'ta', :'q1', :'alice');
update public.proformas set status = 'issued' where id = :'p2';
select test.ok((select number = 'PF-' || to_char(now(), 'YYYY') || '-0002' from public.proformas where id = :'p2'), 'plusieurs pro forma par devis : numéro suivant');

-- Annulation
select test.affects(format($$update public.proformas set status = 'void' where id = %L$$, :'p2'), 1, 'annulation d''une pro forma émise');
select test.throws(format($$update public.proformas set status = 'issued' where id = %L$$, :'p2'), 'une pro forma annulée est figée', 'proforma_void');
select test.throws(format($$select public.convert_proforma(%L)$$, :'p2'), 'une pro forma annulée ne se convertit pas', 'proforma_not_issued');

-- ---------------------------------------------------------------------
-- 3. Conversion en facture
-- ---------------------------------------------------------------------
select test.throws(format($$select public.convert_proforma(%L)$$, :'p1'), 'devis non accepté : conversion refusée', 'quote_not_accepted');
update public.quotes set status = 'accepted' where id = :'q1';
select test.affects(format($$update public.quotes set status = 'accepted' where id = %L$$, :'q1'), 1, 'devis accepté');
select public.convert_proforma(:'p1', :'inv1');
select test.ok((select status = 'converted' and invoice_id = :'inv1' from public.proformas where id = :'p1'), 'pro forma convertie, liée à la facture');
select test.ok((select status = 'planned' and mode = 'fixed' and total = 1180000 and label like 'Pro forma PF-%' from public.invoices where id = :'inv1'), 'tranche planifiée du montant exact de la pro forma');
select test.throws(format($$select public.convert_proforma(%L)$$, :'p1'), 'double conversion refusée', 'proforma_not_issued');
select test.throws(format($$update public.proformas set status = 'void' where id = %L$$, :'p1'), 'une pro forma convertie ne s''annule pas', 'proforma_converted');
-- Supprimer la tranche : la pro forma redevient émise
select test.affects(format($$delete from public.invoices where id = %L$$, :'inv1'), 1, 'tranche planifiée supprimée');
select test.ok((select status = 'issued' and invoice_id is null from public.proformas where id = :'p1'), 'la pro forma redevient « émise »');

-- Devis modifié depuis l'émission : conversion refusée
insert into public.quotes (id, tenant_id, title, created_by) values ('f1111111-1111-4111-8111-111111111111', :'ta', 'Dérive', :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price) values (:'ta', 'f1111111-1111-4111-8111-111111111111', 1, 'A', 'u', 1, 100);
insert into public.proformas (id, tenant_id, quote_id, created_by) values (:'p3', :'ta', 'f1111111-1111-4111-8111-111111111111', :'alice');
update public.proformas set status = 'issued' where id = :'p3';
update public.quote_items set unit_price = 500 where quote_id = 'f1111111-1111-4111-8111-111111111111';
update public.quotes set status = 'accepted' where id = 'f1111111-1111-4111-8111-111111111111';
select test.throws(format($$select public.convert_proforma(%L)$$, :'p3'), 'devis changé depuis l''émission : conversion refusée', 'proforma_outdated');
reset role;

-- ---------------------------------------------------------------------
-- 4. Cloisonnement et rôles
-- ---------------------------------------------------------------------
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.proformas), 'Bob ne voit aucune pro forma d''Alice');
select test.throws(format($$insert into public.proformas (tenant_id, quote_id, created_by) values (%L, %L, %L)$$, :'ta', :'q1', :'bob'), 'Bob ne peut pas créer de pro forma chez Alice', 'row-level security');
select test.affects(format($$update public.proformas set status = 'void' where id = %L$$, :'p1'), 0, 'Bob ne peut pas annuler une pro forma d''Alice');
select test.throws(format($$select public.convert_proforma(%L)$$, :'p1'), 'Bob ne peut pas convertir une pro forma d''Alice', 'proforma_not_found');
reset role;

select test.login(:'vic');
select test.ok((select count(*) >= 2 from public.proformas), 'un lecteur voit les pro forma');
select test.throws(format($$insert into public.proformas (tenant_id, quote_id, created_by) values (%L, %L, %L)$$, :'ta', :'q1', :'vic'), 'un lecteur ne peut pas créer de pro forma', 'row-level security');
select test.throws(format($$select public.convert_proforma(%L)$$, :'p1'), 'un lecteur ne peut pas convertir', 'proforma_not_found');
reset role;

select test.anon();
select test.throws($$select * from public.proformas$$, 'anon ne lit pas les pro forma', 'permission denied');
select test.throws(format($$select public.convert_proforma(%L)$$, :'p1'), 'anon ne peut pas appeler la conversion', 'permission denied');
reset role;

select '=== TESTS 0014 : PASSÉS ===' as result;
rollback;
