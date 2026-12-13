-- =====================================================================
--  Tests de la migration 0016 : « J'ai reçu un paiement » (facture ponctuelle émise + paiement, d'un seul bloc)
--  Devis : 1 000 000 HT, TVA 18 % → TTC 1 180 000.
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set qd '33333333-3333-4333-8333-333333333333'
\set i1 'a1111111-1111-4111-8111-111111111111'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'vic', 'vic@test');
select test.login(:'alice'); select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');   select public.create_tenant('Bob BTP')   as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'vic', 'viewer');

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'q1', :'ta', 'Villa', 18, :'alice'), (:'qd', :'ta', 'Brouillon', 18, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price) values (:'ta', :'q1', 1, 'Gros œuvre', 1, 1000000), (:'ta', :'qd', 1, 'x', 1, 1000);

-- Devis non accepté : refusé, rien n'est créé
select test.throws(format($$select public.receive_payment(%L, 100000, 'cash')$$, :'qd'), 'devis brouillon : paiement refusé', 'quote_not_accepted');
select test.ok(not exists (select 1 from public.invoices where quote_id = :'qd'), 'devis brouillon : aucune facture créée');
update public.quotes set status = 'accepted' where id = :'q1';

-- Cas nominal : facture émise numérotée, payée en totalité, avec le paiement
select public.receive_payment(:'q1', 300000, 'mobile_money', current_date, 'Acompte main d''œuvre', 'Wave', 'TX-42', :'i1');
select test.ok((select status = 'issued' and number ~ '^FAC-[0-9]{4}-0001$' and total = 300000 and paid = 300000 and mode = 'fixed' and label = 'Acompte main d''œuvre'
                  and issuer is not null from public.invoices where id = :'i1'),
               'facture émise, numérotée, totalement payée');
select test.ok((select count(*) = 1 and sum(amount) = 300000 and min(provider) = 'Wave' and min(reference) = 'TX-42' from public.payments where invoice_id = :'i1'), 'paiement enregistré avec opérateur et référence');

-- Libellé par défaut, opérateur ignoré hors Mobile Money / virement
select public.receive_payment(:'q1', 100000, 'cash', current_date, null, 'Wave') as i2 \gset
select test.ok((select label = 'Paiement reçu' and status = 'issued' from public.invoices where id = :'i2'), 'libellé par défaut « Paiement reçu »');
select test.ok((select provider is null from public.payments where invoice_id = :'i2'), 'espèces : pas d''opérateur');

-- Rejeu avec le même identifiant : refusé, aucun doublon
select test.throws(format($$select public.receive_payment(%L, 300000, 'mobile_money', current_date, 'Acompte', null, null, %L)$$, :'q1', :'i1'), 'envoi rejoué : pas de doublon', 'duplicate key');
select test.ok((select count(*) = 1 from public.payments where invoice_id = :'i1'), 'toujours un seul paiement');

-- Plafond : le total des factures ne dépasse pas le devis (1 180 000 - 300 000 - 100 000 = 780 000 restants)
select test.throws(format($$select public.receive_payment(%L, 800000, 'cash')$$, :'q1'), 'montant au-dessus du reste du devis refusé', 'invoice_exceeds_quote');
select test.throws(format($$select public.receive_payment(%L, 0, 'cash')$$, :'q1'), 'montant nul refusé');
select test.throws(format($$select public.receive_payment(%L, 1000, 'cash', current_date + 5)$$, :'q1'), 'date future refusée', 'payment_in_future');
select test.ok((select count(*) = 2 from public.invoices where quote_id = :'q1'), 'les refus n''ont rien créé (atomicité)');

-- Dates passées acceptées ; solde exact
select public.receive_payment(:'q1', 780000, 'bank_transfer', current_date - 10, 'Solde', 'BOA', 'VIR-9');
select test.ok((select sum(paid) = 1180000 and sum(total) = 1180000 from public.invoices where quote_id = :'q1'), 'devis entièrement encaissé');
select test.throws(format($$select public.receive_payment(%L, 1, 'cash')$$, :'q1'), 'plus rien à encaisser', 'invoice_exceeds_quote');

-- Autres utilisateurs : une autre entreprise ne voit pas le devis ; un lecteur ne peut pas écrire ; anon n'a aucun droit
select test.login(:'bob');
select test.throws(format($$select public.receive_payment(%L, 1000, 'cash')$$, :'q1'), 'autre entreprise : devis introuvable', 'quote_not_found');
reset role;
select test.login(:'vic');
select test.throws(format($$select public.receive_payment(%L, 1000, 'cash')$$, :'q1'), 'lecteur : refusé');
reset role;
select test.anon();
select test.throws(format($$select public.receive_payment(%L, 1000, 'cash')$$, :'q1'), 'anon : aucun droit', 'permission denied');
reset role;

select '=== TESTS 0016 : PASSÉS ===' as result;
rollback;
