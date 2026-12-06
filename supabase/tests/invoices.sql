-- =====================================================================
--  Tests de la migration 0010 : factures, acomptes et paiements
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/invoices.sql
--  Devis : 1 000 000 HT, remise 0, TVA 18 % → TVA 180 000, TTC 1 180 000 (HT après remise 1 000 000).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set qd '33333333-3333-4333-8333-333333333333'
\set i1 'a1111111-1111-4111-8111-111111111111'
\set i2 'a2222222-2222-4222-8222-222222222222'
\set i3 'a3333333-3333-4333-8333-333333333333'
\set i4 'a4444444-4444-4444-8444-444444444444'
\set q3 '44444444-4444-4444-8444-444444444444'
\set r1 'b1111111-1111-4111-8111-111111111111'
\set r2 'b2222222-2222-4222-8222-222222222222'
\set r3 'b3333333-3333-4333-8333-333333333333'
\set r4 'b4444444-4444-4444-8444-444444444444'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer');

-- Devis accepté de 1 000 000 HT + 18 % ; un devis brouillon
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q1', :'ta', 'Villa', 18, :'alice'), (:'qd', :'ta', 'Brouillon', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values
  (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000), (:'ta', :'qd', 1, 'x', 1, 1000);
select test.ok((select total = 1180000 and tax_amount = 180000 from public.quotes where id = :'q1'), 'devis : TTC 1 180 000 dont TVA 180 000');

-- Pas de facture sur un devis non accepté
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, created_by) values (%L, %L, %L, 'Acompte', 'percent', 30, %L)$$, :'i1', :'ta', :'qd', :'alice'),
                   'facture sur devis brouillon refusée', 'quote_not_accepted');
update public.quotes set status = 'accepted' where id = :'q1';

-- ---------------------------------------------------------------------
-- Montants : % (30 % de 1 180 000 = 354 000), fixe, solde = reste exact (HT et TVA compris)
-- ---------------------------------------------------------------------
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'i1', :'ta', :'q1', 'Acompte 30 %', 1, 'percent', 30, :'alice');
select test.ok((select total = 354000 and net = 300000 and tax = 54000 and status = 'planned' and number is null and paid = 0 from public.invoices where id = :'i1'),
               '30 % : 354 000 TTC = 300 000 HT + 54 000 TVA, planifiée, sans numéro');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, requested, created_by) values (:'i2', :'ta', :'q1', 'Acompte fixe', 2, 'fixed', 200000, :'alice');
select test.ok((select total = 200000 and net = 169491.53 and tax = 30508.47 from public.invoices where id = :'i2'), 'montant fixe 200 000 TTC : HT/TVA au prorata (169 491,53 + 30 508,47)');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, created_by) values (:'i3', :'ta', :'q1', 'Solde', 3, 'balance', :'alice');
select test.ok((select total = 626000 from public.invoices where id = :'i3'), 'solde = 1 180 000 − 354 000 − 200 000 = 626 000');
select test.ok((select sum(total) = 1180000 and sum(net) = 1000000 and sum(tax) = 180000 from public.invoices where quote_id = :'q1'),
               'la somme des tranches retombe exactement sur le devis : TTC, HT et TVA');

-- Le solde planifié suit les autres tranches (changement, ajout, suppression)
update public.invoices set pct = 20 where id = :'i1';   -- 236 000 au lieu de 354 000
select test.ok((select total = 744000 from public.invoices where id = :'i3'), 'solde recalculé quand une tranche change (744 000)');
select test.ok((select sum(total) = 1180000 and sum(net) = 1000000 from public.invoices where quote_id = :'q1'), 'somme toujours exacte après changement');
delete from public.invoices where id = :'i2';
select test.ok((select total = 944000 from public.invoices where id = :'i3'), 'solde recalculé après suppression d''une tranche (944 000)');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, requested, created_by) values (:'i2', :'ta', :'q1', 'Acompte fixe', 2, 'fixed', 200000, :'alice');
select test.ok((select total = 744000 from public.invoices where id = :'i3'), 'solde recalculé après ajout');

-- Refus : dépassement, deuxième solde, champs incohérents, client non autorisé à écrire les montants
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, requested, created_by) values (%L, %L, %L, 'Trop', 'fixed', 900000, %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'tranche au-delà du reste refusée', 'invoice_exceeds_quote');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, created_by) values (%L, %L, %L, 'Solde 2', 'balance', %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'un seul solde par devis', 'balance_exists');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, requested, created_by) values (%L, %L, %L, 'x', 'percent', 10, 5, %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'pourcentage avec montant refusé', 'invoices_check');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, created_by) values (%L, %L, %L, 'x', 'percent', 101, %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'pourcentage > 100 refusé (dépasse de toute façon le devis)', 'invoice_exceeds_quote');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, total, created_by) values (%L, %L, %L, 'x', 'percent', 10, 1, %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'le client ne peut pas écrire le total', 'permission denied');
select test.throws(format($$update public.invoices set paid = 1 where id = %L$$, :'i1'), 'le client ne peut pas écrire « encaissé »', 'permission denied');
select test.throws(format($$update public.invoices set number = 'FAC-X' where id = %L$$, :'i1'), 'le client ne peut pas écrire le numéro', 'permission denied');
select test.throws(format($$update public.invoices set status = 'void' where id = %L$$, :'i1'), 'une tranche planifiée ne s''annule pas (on la supprime)', 'invoice_frozen');

-- Un devis qui a des tranches non annulées ne peut plus changer de statut
select test.throws(format($$update public.quotes set status = 'draft' where id = %L$$, :'q1'), 'devis non démotable avec des factures', 'invoice_exists');
select test.affects(format($$delete from public.quotes where id = %L$$, :'q1'), 0, 'devis accepté non supprimable par le client (RLS : brouillons seulement)');
reset role;
select test.throws(format($$delete from public.quotes where id = %L$$, :'q1'), 'même en direct, un devis facturé ne se supprime pas (clé étrangère)', 'invoices_quote_fk');
select test.login(:'alice');

-- ---------------------------------------------------------------------
-- Émission : numéro séquentiel, date du jour, montants figés
-- ---------------------------------------------------------------------
update public.invoices set status = 'issued' where id = :'i1';
select test.ok((select status = 'issued' and number = 'FAC-' || to_char(now(), 'YYYY') || '-0001' and issued_on = current_date and total = 236000 from public.invoices where id = :'i1'),
               'émission : FAC-AAAA-0001, date du jour');
update public.invoices set status = 'issued' where id = :'i2';
select test.ok((select number = 'FAC-' || to_char(now(), 'YYYY') || '-0002' from public.invoices where id = :'i2'), 'deuxième numéro : 0002');
select test.throws(format($$update public.invoices set pct = 50 where id = %L$$, :'i1'), 'facture émise : montant figé', 'invoice_frozen');
select test.throws(format($$update public.invoices set label = 'Autre' where id = %L$$, :'i1'), 'facture émise : libellé figé', 'invoice_frozen');
select test.throws(format($$update public.invoices set status = 'planned' where id = %L$$, :'i1'), 'facture émise : ne redevient pas planifiée', 'invoice_frozen');
select test.affects(format($$delete from public.invoices where id = %L$$, :'i1'), 0, 'facture émise : non supprimable par le client (RLS : tranches planifiées seulement)');
reset role;
select test.throws(format($$delete from public.invoices where id = %L$$, :'i1'), 'facture émise : même en direct, le trigger refuse la suppression', 'invoice_frozen');
select test.login(:'alice');
select test.affects(format($$update public.invoices set due_on = current_date + 30, notes = 'Payable à 30 jours' where id = %L$$, :'i1'), 1, 'échéance et note modifiables après émission');
select test.ok((select total = 744000 from public.invoices where id = :'i3'), 'solde inchangé par l''émission des autres tranches');

-- ---------------------------------------------------------------------
-- Paiements
-- ---------------------------------------------------------------------
select test.throws(format($$insert into public.payments (tenant_id, invoice_id, method, amount, created_by) values (%L, %L, 'cash', 1000, %L)$$, :'ta', :'i3', :'alice'),
                   'paiement sur facture non émise refusé', 'invoice_not_issued');
insert into public.payments (tenant_id, invoice_id, method, amount, provider, reference, created_by) values (:'ta', :'i1', 'mobile_money', 100000, 'Wave', 'TX-001', :'alice');
select test.ok((select paid = 100000 from public.invoices where id = :'i1'), 'encaissé tenu à jour par le trigger');
insert into public.payments (tenant_id, invoice_id, method, amount, reference, created_by) values (:'ta', :'i1', 'cheque', 136000, 'CHQ 0042', :'alice');
select test.ok((select paid = 236000 from public.invoices where id = :'i1'), 'facture soldée (236 000)');
select test.throws(format($$insert into public.payments (tenant_id, invoice_id, method, amount, created_by) values (%L, %L, 'cash', 0.01, %L)$$, :'ta', :'i1', :'alice'),
                   'paiement au-delà de la facture refusé', 'overpayment');
select test.throws(format($$insert into public.payments (tenant_id, invoice_id, method, amount, created_by) values (%L, %L, 'carte', 1, %L)$$, :'ta', :'i2', :'alice'),
                   'moyen de paiement inconnu refusé', 'payments_method_check');
select test.throws(format($$insert into public.payments (tenant_id, invoice_id, method, amount, paid_on, created_by) values (%L, %L, 'cash', 1, current_date + 10, %L)$$, :'ta', :'i2', :'alice'),
                   'paiement daté dans le futur refusé', 'payment_in_future');
select test.throws(format($$update public.invoices set status = 'void' where id = %L$$, :'i1'), 'facture encaissée : non annulable', 'invoice_has_payments');
-- Corriger une erreur : supprimer un paiement remet l'encaissé à jour
delete from public.payments where invoice_id = :'i1' and method = 'cheque';
select test.ok((select paid = 100000 from public.invoices where id = :'i1'), 'paiement supprimé : encaissé recalculé');
update public.payments set amount = 120000 where invoice_id = :'i1';
select test.ok((select paid = 120000 from public.invoices where id = :'i1'), 'paiement corrigé : encaissé recalculé');
select test.throws(format($$update public.payments set invoice_id = %L where invoice_id = %L$$, :'i2', :'i1'), 'un paiement ne change pas de facture', 'permission denied');

-- Annulation d'une facture sans paiement : le reste à facturer remonte, le solde suit
update public.invoices set status = 'void' where id = :'i2';
select test.ok((select total = 944000 from public.invoices where id = :'i3'), 'facture annulée : le solde la récupère (1 180 000 − 236 000 = 944 000)');
select test.throws(format($$update public.invoices set notes = 'x' where id = %L$$, :'i2'), 'facture annulée : plus modifiable', 'invoice_void');
-- Émission du solde : somme exacte, devis soldé
update public.invoices set status = 'issued' where id = :'i3';
select test.ok((select sum(total) = 1180000 and sum(net) = 1000000 and sum(tax) = 180000 from public.invoices where quote_id = :'q1' and status = 'issued'),
               'devis entièrement facturé : TTC, HT et TVA retombent exactement');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, created_by) values (%L, %L, %L, 'Encore', 'percent', 1, %L)$$, :'i4', :'ta', :'q1', :'alice'),
                   'plus rien à facturer', 'invoice_exceeds_quote');

-- ---------------------------------------------------------------------
-- Arrondi : 33,33 % + 33,33 % + 33,34 % d'un devis à centimes (revue indépendante : refusé d'un centime avant correction)
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q2', :'ta', 'Centimes', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q2', 1, 'Travaux', 1, 123457);
update public.quotes set status = 'accepted' where id = :'q2';
select test.ok((select total = 145679.26 from public.quotes where id = :'q2'), 'devis à centimes : TTC 145 679,26');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'r1', :'ta', :'q2', 'T1', 1, 'percent', 33.33, :'alice');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'r2', :'ta', :'q2', 'T2', 2, 'percent', 33.33, :'alice');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (:'r3', :'ta', :'q2', 'T3', 3, 'percent', 33.34, :'alice');
select test.ok((select sum(total) = 145679.26 from public.invoices where quote_id = :'q2'), '33,33 + 33,33 + 33,34 % : le dernier est ramené au reste, somme = devis au centime');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, requested, created_by) values (%L, %L, %L, 'Trop', 'fixed', 0.02, %L)$$, :'r4', :'ta', :'q2', :'alice'),
                   'un dépassement réel de 2 centimes reste refusé', 'invoice_exceeds_quote');

-- ---------------------------------------------------------------------
-- Solde planifié tombé à 0 : modifiable, supprimable, jamais émettable
-- ---------------------------------------------------------------------
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q3', :'ta', 'Petit chantier', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q3', 1, 'Travaux', 1, 1000);
update public.quotes set status = 'accepted' where id = :'q3';
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, created_by) values (:'i4', :'ta', :'q3', 'Solde', 2, 'balance', :'alice');
insert into public.invoices (id, tenant_id, quote_id, label, position, mode, pct, created_by) values (gen_random_uuid(), :'ta', :'q3', 'Tout', 1, 'percent', 100, :'alice');
select test.ok((select total = 0 from public.invoices where id = :'i4'), 'solde planifié à 0 quand une tranche à 100 % couvre le devis');
select test.affects(format($$update public.invoices set due_on = current_date + 5, position = 9 where id = %L$$, :'i4'), 1, 'solde à 0 : échéance et position restent modifiables');
select test.throws(format($$update public.invoices set status = 'issued' where id = %L$$, :'i4'), 'solde à 0 : non émettable', 'nothing_to_invoice');

-- ---------------------------------------------------------------------
-- Instantané figé à l'émission : émetteur et client
-- ---------------------------------------------------------------------
insert into public.company_profiles (tenant_id, legal_name, address, tax_id) values (:'ta', 'Alice SARL', 'Rue 1, Abidjan', 'NIF-123');
update public.invoices set status = 'issued' where quote_id = :'q3' and mode = 'percent';
select test.ok((select issuer ->> 'legal_name' = 'Alice SARL' and issuer ->> 'address' = 'Rue 1, Abidjan' and issuer ->> 'tax_id' = 'NIF-123' and issuer ->> 'name' = 'Alice BTP'
                from public.invoices where quote_id = :'q3' and mode = 'percent'), 'émission : identité de l''émetteur figée dans la facture');
update public.company_profiles set legal_name = 'Autre nom', address = 'Ailleurs' where tenant_id = :'ta';
select test.ok((select issuer ->> 'legal_name' = 'Alice SARL' and issuer ->> 'address' = 'Rue 1, Abidjan' from public.invoices where quote_id = :'q3' and mode = 'percent'),
               'modifier le profil après coup ne change pas une facture émise');
select test.throws(format($$update public.invoices set issuer = '{}'::jsonb where id = %L$$, :'i4'), 'le client ne peut pas écrire l''instantané', 'permission denied');
select test.ok((select issuer is null and recipient is null from public.invoices where id = :'i4'), 'tranche non émise : pas d''instantané');

-- Journal d'audit : émission, annulation
reset role;
select test.ok(exists (select 1 from public.audit_log where action = 'invoices.issued' and entity_id = :'i3' and meta ->> 'number' like 'FAC-%'), 'audit : émission tracée avec son numéro');
select test.ok(exists (select 1 from public.audit_log where action = 'invoices.void' and entity_id = :'i2'), 'audit : annulation tracée');
select test.ok(exists (select 1 from public.audit_log where action = 'payments.insert' and meta ->> 'invoice_id' = :'i1'), 'audit : paiement tracé');
-- Suppression d'un utilisateur créateur (ON DELETE SET NULL) : une facture annulée ou émise ne bloque pas
update public.invoices set created_by = null where id = :'i2';
update public.invoices set created_by = null where id = :'i3';
select test.ok((select created_by is null from public.invoices where id = :'i2'), 'facture annulée : created_by remis à NULL sans erreur (suppression d''un utilisateur)');

-- ---------------------------------------------------------------------
-- Cloisonnement et rôles
-- ---------------------------------------------------------------------
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.invoices) and (select count(*) = 0 from public.payments), 'une autre entreprise ne voit ni factures ni paiements');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, created_by) values (%L, %L, %L, 'x', 'percent', 10, %L)$$, :'i4', :'tb', :'q1', :'bob'),
                   'facture sur le devis d''une autre entreprise refusée (devis introuvable pour son entreprise)', 'quote_not_found');
select test.throws(format($$insert into public.invoices (id, tenant_id, quote_id, label, mode, pct, created_by) values (%L, %L, %L, 'x', 'percent', 10, %L)$$, :'i4', :'ta', :'q1', :'bob'),
                   'facture dans une autre entreprise refusée', 'row-level security');
select test.login(:'vic');
select test.ok((select count(*) >= 3 from public.invoices), 'un lecteur voit les factures');
select test.throws(format($$insert into public.payments (tenant_id, invoice_id, method, amount, created_by) values (%L, %L, 'cash', 1, %L)$$, :'ta', :'i3', :'vic'),
                   'un lecteur ne peut pas encaisser', 'row-level security');
select test.affects(format($$update public.invoices set notes = 'x' where id = %L$$, :'i3'), 0, 'un lecteur ne modifie aucune facture (RLS : 0 ligne)');
reset role;
select test.anon();
select test.throws('select * from public.invoices', 'anon sans accès aux factures', 'permission denied');
reset role;

-- Suppression d'une entreprise qui a des factures émises, des paiements et des tranches : la cascade ne doit pas être bloquée
delete from public.tenants where id = :'ta';
select test.ok(not exists (select 1 from public.invoices where tenant_id = :'ta') and not exists (select 1 from public.payments where tenant_id = :'ta'), 'entreprise supprimée : factures et paiements partent avec elle');

select '=== TESTS 0010 : PASSÉS ===' as result;
rollback;
