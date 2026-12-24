-- =====================================================================
--  Tests de la migration 0021 : avenants au devis accepté (plus- et moins-values) et plafond de facturation = marché
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/amendments.sql
--  Devis q1 : 1 000 000 HT + 18 % = 1 180 000 TTC.
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set qd '33333333-3333-4333-8333-333333333333'
\set qb '44444444-4444-4444-8444-444444444444'
\set a1 'c1111111-1111-4111-8111-111111111111'
\set a2 'c2222222-2222-4222-8222-222222222222'
\set a3 'c3333333-3333-4333-8333-333333333333'
\set a4 'c4444444-4444-4444-8444-444444444444'
\set a5 'c5555555-5555-4555-8555-555555555555'
\set a6 'c6666666-6666-4666-8666-666666666666'
\set s1 'd1111111-1111-4111-8111-111111111111'
\set s2 'd2222222-2222-4222-8222-222222222222'
\set s3 'd3333333-3333-4333-8333-333333333333'
\set s4 'd4444444-4444-4444-8444-444444444444'
\set s5 'd5555555-5555-4555-8555-555555555555'
\set s6 'd6666666-6666-4666-8666-666666666666'
\set f1 'e1111111-1111-4111-8111-111111111111'
\set f2 'e2222222-2222-4222-8222-222222222222'
\set f3 'e3333333-3333-4333-8333-333333333333'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'enterprise' where id in (:'ta', :'tb');
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer');

select test.login(:'bob');
insert into public.quotes (id, tenant_id, title, created_by) values (:'qb', :'tb', 'Devis de Bob', :'bob');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'tb', :'qb', 1, 'Ligne de Bob', 1, 1000);
select id as bob_item from public.quote_items where quote_id = :'qb' \gset

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values
  (:'q1', :'ta', 'Villa', 18, :'alice'), (:'q2', :'ta', 'Atelier', 18, :'alice'), (:'qd', :'ta', 'Brouillon', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values
  (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000), (:'ta', :'q2', 1, 'Dalle', 1, 50000), (:'ta', :'qd', 1, 'x', 1, 1000);
select id as q1_item from public.quote_items where quote_id = :'q1' \gset
select id as qd_item from public.quote_items where quote_id = :'qd' \gset

-- Un avenant ne se rattache qu'à un devis ACCEPTÉ
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (%L, %L, %L, 'Trop tôt', %L)$$, :'a1', :'ta', :'qd', :'alice'),
                   'avenant sur devis brouillon refusé', 'quote_not_accepted');
update public.quotes set status = 'accepted' where id in (:'q1', :'q2');

-- Droits : lecteur et autre entreprise ne créent rien ; aucun sondage entre entreprises
select test.login(:'vic');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (%L, %L, %L, 'Lecteur', %L)$$, :'a1', :'ta', :'q1', :'vic'),
                   'un lecteur ne crée pas d''avenant', 'row-level security');
select test.login(:'bob');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (%L, %L, %L, 'Intrus', %L)$$, :'a1', :'ta', :'q1', :'bob'),
                   'une autre entreprise ne crée pas d''avenant', 'row-level security');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (%L, %L, %L, 'Sondage', %L)$$, :'a1', :'tb', :'q1', :'bob'),
                   'devis d''une autre entreprise : introuvable, sans fuite', 'quote_not_found');

-- ---------------------------------------------------------------------
-- Création : numéro, état, devise, TVA copiés ; montants jamais écrits par le client
-- ---------------------------------------------------------------------
select test.login(:'alice');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, number, created_by) values (%L, %L, %L, 'x', 'AV-X', %L)$$, :'a1', :'ta', :'q1', :'alice'),
                   'le client ne choisit pas le numéro', 'permission denied');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, total, created_by) values (%L, %L, %L, 'x', 5, %L)$$, :'a1', :'ta', :'q1', :'alice'),
                   'le client ne choisit pas le total', 'permission denied');
select test.throws(format($$insert into public.amendments (id, tenant_id, quote_id, title, status, created_by) values (%L, %L, %L, 'x', 'accepted', %L)$$, :'a1', :'ta', :'q1', :'alice'),
                   'un avenant ne naît pas accepté', 'permission denied');
insert into public.amendments (id, tenant_id, quote_id, title, reason, created_by) values (:'a1', :'ta', :'q1', 'Terrasse couverte', 'Demande du client', :'alice');
select test.ok((select number = 'AV-' || to_char(now(), 'YYYY') || '-0001' and status = 'draft' and currency = 'XOF' and tva_rate = 18 and total = 0 and accepted_on is null
                  from public.amendments where id = :'a1'), 'avenant créé : AV-AAAA-0001, brouillon, devise et TVA du devis');
insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (:'a2', :'ta', :'q1', 'Suppression du carrelage', :'alice');
select test.ok((select number = 'AV-' || to_char(now(), 'YYYY') || '-0002' from public.amendments where id = :'a2'), 'numéro suivant : 0002');

-- ---------------------------------------------------------------------
-- Lignes : plus-values, moins-values, arrondis calculés par la base
-- ---------------------------------------------------------------------
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, qty, unit_price, sign) values (:'s1', :'ta', :'a1', 1, 'Dalle terrasse', 1, 500000, 1);
select test.ok((select subtotal = 500000 and tax_amount = 90000 and total = 590000 from public.amendments where id = :'a1'), 'une plus-value : 500 000 HT + 90 000 TVA = 590 000');
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, unit, qty, unit_price, sign, base_item_id)
  values (:'s2', :'ta', :'a1', 2, 'Moins-value gros œuvre', 'm²', 2.5, 10000.01, -1, :'q1_item');
select test.ok((select subtotal = 474999.97 and tax_amount = 85499.99 and total = 560499.96 from public.amendments where id = :'a1'),
               'plus et moins-value : 500 000 − 25 000,03 = 474 999,97 HT ; TVA 85 499,99 ; TTC 560 499,96');
update public.amendment_items set qty = 1 where id = :'s2';
select test.ok((select subtotal = 489999.99 and tax_amount = 88200.00 and total = 578199.99 from public.amendments where id = :'a1'), 'ligne modifiée : montants recalculés');
update public.amendment_items set qty = 2.5 where id = :'s2';
select test.ok((select total = 560499.96 from public.amendments where id = :'a1'), 'ligne remise : 560 499,96');

-- Total négatif, arrondi de la TVA « moitié vers l'extérieur » (−18 000,045 → −18 000,05)
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, qty, unit_price, sign) values (:'s3', :'ta', :'a2', 1, 'Carrelage non posé', 1, 100000.25, -1);
select test.ok((select subtotal = -100000.25 and tax_amount = -18000.05 and total = -118000.30 from public.amendments where id = :'a2'),
               'moins-value seule : −100 000,25 HT, TVA −18 000,05, TTC −118 000,30');

-- Le client n'écrit ni les montants ni la ligne d'une autre entreprise
select test.throws(format($$update public.amendments set total = 1 where id = %L$$, :'a1'), 'le client ne peut pas écrire le total', 'permission denied');
select test.throws(format($$update public.amendments set number = 'AV-X' where id = %L$$, :'a1'), 'le client ne peut pas écrire le numéro', 'permission denied');
select test.throws(format($$update public.amendments set tva_rate = 0 where id = %L$$, :'a1'), 'le client ne peut pas changer la TVA', 'permission denied');
select test.throws(format($$update public.amendment_items set amendment_id = %L where id = %L$$, :'a2', :'s1'), 'une ligne ne change pas d''avenant', 'permission denied');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price, sign, base_item_id) values (%L, %L, 'x', 1, 1, -1, %L)$$, :'ta', :'a1', :'bob_item'),
                   'ligne de base d''une autre entreprise refusée', 'amendment_bad_base');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price, sign, base_item_id) values (%L, %L, 'x', 1, 1, -1, %L)$$, :'ta', :'a1', :'qd_item'),
                   'ligne de base d''un autre devis refusée', 'amendment_bad_base');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price, sign, base_item_id) values (%L, %L, 'x', 1, 1, 1, %L)$$, :'ta', :'a1', :'q1_item'),
                   'ligne de base seulement pour une moins-value', 'amendment_items_check');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price, sign) values (%L, %L, 'x', 1, 1, 2)$$, :'ta', :'a1'),
                   'signe inconnu refusé', 'amendment_items_sign_check');
select test.login(:'bob');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price) values (%L, %L, 'x', 1, 1)$$, :'ta', :'a1'),
                   'autre entreprise : pas de ligne dans mon avenant', 'row-level security');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price) values (%L, %L, 'x', 1, 1)$$, :'tb', :'a1'),
                   'autre entreprise : avenant introuvable, sans fuite', 'amendment_not_found');
select test.ok((select count(*) = 0 from public.amendments), 'autre entreprise : ne voit aucun avenant');
select test.login(:'vic');
select test.ok((select count(*) = 2 from public.amendments), 'lecteur : voit les avenants');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price) values (%L, %L, 'x', 1, 1)$$, :'ta', :'a1'), 'lecteur : n''écrit pas de ligne', 'row-level security');
select test.affects(format($$update public.amendments set title = 'Piraté' where id = %L$$, :'a1'), 0, 'lecteur : ne modifie pas un avenant');
select test.login(:'alice');

-- ---------------------------------------------------------------------
-- Acceptation (accord du client marqué à la main) et plafond de facturation
-- ---------------------------------------------------------------------
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, requested, created_by) values (%L, %L, %L, 'Avant avenant', 'fixed', 1700000, %L)$$, :'f1', :'ta', :'q1', :'alice'),
                   'brouillon d''avenant : le plafond reste le devis', 'invoice_exceeds_quote');
select test.throws(format($$update public.amendments set status = 'accepted', accepted_on = current_date + 1 where id = %L$$, :'a1'), 'date d''accord future refusée', 'amendment_bad_date');
select test.throws(format($$update public.amendments set status = 'accepted', accepted_on = current_date - 1 where id = %L$$, :'a1'), 'date d''accord avant l''avenant refusée', 'amendment_bad_date');
insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (:'a3', :'ta', :'q1', 'Vide', :'alice');
select test.throws(format($$update public.amendments set status = 'accepted' where id = %L$$, :'a3'), 'avenant sans ligne : non acceptable', 'amendment_empty');
select test.throws(format($$update public.amendments set status = 'void' where id = %L$$, :'a1'), 'un brouillon ne s''annule pas (on le supprime)', 'amendment_frozen');
update public.amendments set status = 'accepted' where id = :'a1';
select test.ok((select status = 'accepted' and accepted_on = current_date and total = 560499.96 from public.amendments where id = :'a1'), 'avenant accepté : date du jour par défaut, montants conservés');
reset role;
select test.ok((select m.total = 1740499.96 and m.tax = 265499.99 from private.market_totals(:'ta', :'q1') m), 'marché = 1 180 000 + 560 499,96 = 1 740 499,96 (TVA 265 499,99)');
select test.login(:'alice');
select test.throws($$select * from private.market_totals('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001')$$, 'le client n''appelle pas le calcul du marché', 'permission denied');
-- Le plafond monte : 1 700 000 > devis mais ≤ marché
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, requested, created_by) values (:'f1', :'ta', :'q1', 'Acompte', 1, 'fixed', 1700000, :'alice');
select test.ok((select total = 1700000 from public.invoices where id = :'f1'), 'facture jusqu''au total du marché (1 700 000 > devis seul)');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, requested, created_by) values (%L, %L, %L, 'Trop', 'fixed', 50000, %L)$$, :'f2', :'ta', :'q1', :'alice'),
                   'au-delà du marché refusé', 'invoice_exceeds_quote');
-- Moins-value acceptée sous le déjà facturé : refusée
select test.throws(format($$update public.amendments set status = 'accepted' where id = %L$$, :'a2'), 'moins-value qui ferait passer le marché sous le facturé', 'amendment_below_invoiced');
update public.invoices set requested = 1000000 where id = :'f1';
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, created_by) values (:'f2', :'ta', :'q1', 'Solde', 2, 'balance', :'alice');
select test.ok((select total = 740499.96 from public.invoices where id = :'f2'), 'solde planifié = marché − autres tranches = 740 499,96');
update public.amendments set status = 'accepted', accepted_on = current_date where id = :'a2';
select test.ok((select total = 622499.66 from public.invoices where id = :'f2'), 'moins-value acceptée : le solde planifié est recalculé (marché 1 622 499,66 − 1 000 000)');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'f3', :'ta', :'q1', '10 %', 3, 'percent', 10, :'alice');
select test.ok((select total = 162249.97 and net + tax = total from public.invoices where id = :'f3'), 'pourcentage calculé sur le marché (10 % de 1 622 499,66)');
delete from public.invoices where id = :'f3';

-- Avenant accepté : figé
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price) values (%L, %L, 'Tard', 1, 1)$$, :'ta', :'a1'), 'avenant accepté : plus de nouvelle ligne', 'amendment_locked');
select test.throws(format($$update public.amendment_items set qty = 9 where id = %L$$, :'s1'), 'avenant accepté : ligne figée', 'amendment_locked');
select test.throws(format($$delete from public.amendment_items where id = %L$$, :'s1'), 'avenant accepté : ligne non supprimable', 'amendment_locked');
select test.throws(format($$update public.amendments set title = 'Autre' where id = %L$$, :'a1'), 'avenant accepté : titre figé', 'amendment_frozen');
select test.throws(format($$update public.amendments set status = 'draft' where id = %L$$, :'a1'), 'avenant accepté : ne redevient pas brouillon', 'amendment_frozen');
select test.throws(format($$update public.amendments set status = 'rejected' where id = %L$$, :'a1'), 'avenant accepté : ne devient pas refusé', 'amendment_frozen');
update public.amendments set accepted_on = current_date - 3 where id = :'a1';
select test.ok((select accepted_on = current_date from public.amendments where id = :'a1'), 'avenant accepté : la date d''accord ne se réécrit pas');
select test.affects(format($$delete from public.amendments where id = %L$$, :'a1'), 0, 'avenant accepté : non supprimable par le client (RLS)');
reset role;
select test.throws(format($$delete from public.amendments where id = %L$$, :'a1'), 'avenant accepté : même en direct, suppression refusée', 'amendment_frozen');
update public.amendments set total = 1, subtotal = 1, tax_amount = 0, number = 'AV-X' where id = :'a1';
select test.ok((select total = 560499.96 and subtotal = 474999.97 and number like 'AV-%-0001' from public.amendments where id = :'a1'), 'même en direct, les montants et le numéro d''un avenant accepté ne bougent pas');
select test.login(:'alice');

-- Devis : tant qu'il a un avenant, il reste accepté
select test.throws(format($$update public.quotes set status = 'draft' where id = %L$$, :'q1'), 'devis non démotable avec avenants', 'amendment_exists');

-- ---------------------------------------------------------------------
-- Annulation d'un avenant accepté : jamais sous le déjà facturé
-- ---------------------------------------------------------------------
update public.invoices set requested = 1100000 where id = :'f1';
update public.invoices set status = 'issued' where id = :'f1';
select test.ok((select status = 'issued' and number is not null from public.invoices where id = :'f1'), 'facture de 1 100 000 émise (marché 1 622 499,66)');
select test.throws(format($$update public.amendments set status = 'void' where id = %L$$, :'a1'), 'annuler la plus-value ferait passer le marché sous le facturé', 'amendment_below_invoiced');
update public.amendments set status = 'void' where id = :'a2';
select test.ok((select status = 'void' from public.amendments where id = :'a2'), 'moins-value annulée (marché 1 740 499,96 ≥ facturé)');
select test.ok((select total = 640499.96 from public.invoices where id = :'f2'), 'annulation : le solde planifié remonte (1 740 499,96 − 1 100 000)');
select test.throws(format($$update public.amendments set status = 'accepted' where id = %L$$, :'a2'), 'avenant annulé : définitif', 'amendment_frozen');
select test.throws(format($$update public.amendments set title = 'x' where id = %L$$, :'a2'), 'avenant annulé : non modifiable', 'amendment_frozen');
select test.affects(format($$delete from public.amendments where id = %L$$, :'a2'), 0, 'avenant annulé : non supprimable (traçabilité)');

-- Moins-value trop forte : refusée à l'acceptation
insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (:'a4', :'ta', :'q1', 'Réduction du lot toiture', :'alice');
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, qty, unit_price, sign, base_item_id) values (:'s4', :'ta', :'a4', 1, 'Toiture retirée', 1, 700000, -1, :'q1_item');
select test.ok((select total = -826000 from public.amendments where id = :'a4'), 'moins-value de 700 000 HT : −826 000 TTC');
select test.throws(format($$update public.amendments set status = 'accepted' where id = %L$$, :'a4'), 'marché 914 499,96 < facturé 1 100 000', 'amendment_below_invoiced');

-- ---------------------------------------------------------------------
-- Avancement des lignes d'un avenant accepté (migration 0022)
-- ---------------------------------------------------------------------
update public.amendment_items set pct = 40, note = 'Coffrage fait', qty_purchased = 3, qty_used = 1.5 where id = :'s1';
select test.ok((select pct = 40 and note = 'Coffrage fait' and qty_purchased = 3 and qty_used = 1.5 and done_on is null from public.amendment_items where id = :'s1'), 'avancement saisi sur un avenant accepté');
update public.amendment_items set pct = 100 where id = :'s1';
select test.ok((select done_on = current_date from public.amendment_items where id = :'s1'), 'date de réalisation posée à 100 %');
update public.amendment_items set pct = 60 where id = :'s1';
select test.ok((select done_on is null from public.amendment_items where id = :'s1'), 'date de réalisation effacée sous 100 %');
select test.ok((select total = 560499.96 from public.amendments where id = :'a1'), 'l''avancement ne change aucun montant');
select test.throws(format($$update public.amendment_items set pct = 10 where id = %L$$, :'s2'), 'une moins-value n''a pas d''avancement', 'amendment_items_progress_only_plus');
select test.throws(format($$update public.amendment_items set pct = 101 where id = %L$$, :'s1'), 'avancement > 100 refusé', 'amendment_items_pct_check');
select test.throws(format($$update public.amendment_items set qty_used = -1 where id = %L$$, :'s1'), 'quantité utilisée négative refusée', 'amendment_items_qty_used_check');
select test.throws(format($$update public.amendment_items set qty = 99, pct = 70 where id = %L$$, :'s1'), 'avenant accepté : le contenu reste figé même avec l''avancement', 'amendment_locked');
select test.throws(format($$update public.amendments set status = 'void' where id = %L$$, :'a1'), 'avenant avec travaux enregistrés : non annulable', 'amendment_has_progress');
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, qty, unit_price) values (:'s6', :'ta', :'a3', 1, 'Brouillon', 1, 10);
select test.throws(format($$update public.amendment_items set pct = 10 where id = %L$$, :'s6'), 'brouillon : pas d''avancement', 'progress_not_allowed');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price, pct) values (%L, %L, 'x', 1, 1, 50)$$, :'ta', :'a3'), 'l''avancement ne s''écrit pas à la création', 'permission denied');
delete from public.amendment_items where id = :'s6';
select test.login(:'vic');
select test.affects(format($$update public.amendment_items set pct = 90 where id = %L$$, :'s1'), 0, 'lecteur : n''écrit pas l''avancement');
select test.login(:'bob');
select test.affects(format($$update public.amendment_items set pct = 90 where id = %L$$, :'s1'), 0, 'autre entreprise : n''écrit pas l''avancement');
select test.login(:'alice');
update public.amendment_items set pct = 0, note = null, qty_purchased = 0, qty_used = 0 where id = :'s1';
select test.ok((select pct = 0 and done_on is null from public.amendment_items where id = :'s1'), 'avancement remis à zéro');

-- Refusé → brouillon → refusé → suppression
insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (:'a5', :'ta', :'q1', 'Option piscine', :'alice');
insert into public.amendment_items (id, tenant_id, amendment_id, position, label, qty, unit_price) values (:'s5', :'ta', :'a5', 1, 'Piscine', 1, 100);
update public.amendments set status = 'rejected' where id = :'a5';
select test.ok((select status = 'rejected' and accepted_on is null and total = 118 from public.amendments where id = :'a5'), 'avenant refusé : montants conservés, pas de date d''accord');
select test.throws(format($$insert into public.amendment_items (tenant_id, amendment_id, label, qty, unit_price) values (%L, %L, 'x', 1, 1)$$, :'ta', :'a5'), 'avenant refusé : lignes figées', 'amendment_locked');
select test.throws(format($$update public.amendments set title = 'x' where id = %L$$, :'a5'), 'avenant refusé : titre figé', 'amendment_frozen');
select test.throws(format($$update public.amendments set status = 'accepted' where id = %L$$, :'a5'), 'refusé → accepté impossible directement', 'amendment_frozen');
update public.amendments set status = 'draft' where id = :'a5';
update public.amendment_items set qty = 2 where id = :'s5';
select test.ok((select status = 'draft' and total = 236 from public.amendments where id = :'a5'), 'repris en brouillon puis modifié : 2 × 100 + 18 % = 236');
update public.amendments set status = 'rejected' where id = :'a5';
select test.affects(format($$delete from public.amendments where id = %L$$, :'a5'), 1, 'avenant refusé : supprimable (lignes parties avec lui)');
select test.ok((select count(*) = 0 from public.amendment_items where amendment_id = :'a5'), 'lignes supprimées en cascade');
select test.affects(format($$delete from public.amendments where id = %L$$, :'a4'), 1, 'brouillon : supprimable');

-- Devis q2 : un brouillon d'avenant bloque le changement de statut du devis
insert into public.amendments (id, tenant_id, quote_id, title, created_by) values (:'a6', :'ta', :'q2', 'Dalle renforcée', :'alice');
select test.throws(format($$update public.quotes set status = 'sent' where id = %L$$, :'q2'), 'avenant en brouillon : le devis reste accepté', 'amendment_exists');
delete from public.amendments where id = :'a6';
update public.quotes set status = 'sent' where id = :'q2';
select test.ok((select status = 'sent' from public.quotes where id = :'q2'), 'sans avenant, le devis peut changer d''état');

-- ---------------------------------------------------------------------
-- Journal d'audit : états et suppressions directes (cascade silencieuse)
-- ---------------------------------------------------------------------
reset role;
select test.ok((select count(*) = 2 from public.audit_log where tenant_id = :'ta' and action = 'amendments.accepted'), 'audit : 2 acceptations');
select test.ok((select count(*) = 1 from public.audit_log where tenant_id = :'ta' and action = 'amendments.void'), 'audit : 1 annulation');
select test.ok((select count(*) = 2 from public.audit_log where tenant_id = :'ta' and action = 'amendments.rejected'), 'audit : 2 refus');
select test.ok((select count(*) = 3 from public.audit_log where tenant_id = :'ta' and action = 'amendments.delete'), 'audit : 3 suppressions directes (refusé, brouillon, brouillon) ; lignes en cascade silencieuses');
select test.ok((select count(*) = 0 from public.audit_log where entity = 'amendment_items'), 'audit : aucune entrée pour les lignes');

rollback;
