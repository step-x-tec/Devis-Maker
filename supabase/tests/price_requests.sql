-- =====================================================================
--  Tests de la migration 0015 : demande de prix fournisseur (accès par jeton secret, sans compte)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/price_requests.sql
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set vic   '00000000-0000-0000-0000-00000000000c'
\set q1 '11111111-1111-4111-8111-111111111111'
\set q2 '22222222-2222-4222-8222-222222222222'
\set i1 'a1111111-1111-4111-8111-111111111111'
\set i2 'a2222222-2222-4222-8222-222222222222'
\set i3 'a3333333-3333-4333-8333-333333333333'
\set i4 'a4444444-4444-4444-8444-444444444444'
\set r1 'b1111111-1111-4111-8111-111111111111'
\set r2 'b2222222-2222-4222-8222-222222222222'
\set r3 'b3333333-3333-4333-8333-333333333333'
\set r4 'b4444444-4444-4444-8444-444444444444'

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
insert into public.company_profiles (tenant_id, legal_name, phone) values (:'ta', 'Alice BTP SARL', '+225 07 00');
insert into public.clients (id, tenant_id, name, phone) values ('e1111111-1111-4111-8111-111111111111', :'ta', 'M. Secret Client', '+225 99 99');
insert into public.quotes (id, tenant_id, title, client_id, created_by) values (:'q1', :'ta', 'Villa', 'e1111111-1111-4111-8111-111111111111', :'alice');
insert into public.quote_items (id, tenant_id, quote_id, position, label, unit, qty, unit_price) values
  (:'i1', :'ta', :'q1', 1, 'Ciment CPJ 45', 'sac', 100, 9999),
  (:'i2', :'ta', :'q1', 2, 'Fer à béton HA10', 'barre', 200, 8888);
insert into public.quote_items (id, tenant_id, quote_id, position, label, unit, qty, unit_price, kind, pct) values (:'i3', :'ta', :'q1', 3, 'Main d''œuvre', 'forfait', 1, 0, 'labor', 10);
insert into public.quote_items (id, tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown) values
  (:'i4', :'ta', :'q1', 4, 'Gravier 15/25', 'm³', 10, 5000, '{"components":[{"kind":"material","label":"x","unit":"u","qty":1,"cost":5000}]}'::jsonb);

-- ---------------------------------------------------------------------
-- 1. Création : jeton en clair une seule fois, jamais relisible
-- ---------------------------------------------------------------------
select public.create_price_request(:'r1', :'q1', 'Quincaillerie du Port', 'Fournitures villa', 'Prix livrés chantier', 10, false, 14, array[:'i1', :'i2']::uuid[]) as tok1 \gset
select test.ok(:'tok1' ~ '^[0-9a-f]{64}$', 'le jeton fait 64 caractères hexadécimaux');
select test.ok((select count(*) = 2 from public.price_request_lines where request_id = :'r1'), 'la demande contient les 2 lignes choisies');
select test.throws($$select token_hash from public.price_requests$$, 'token_hash illisible côté client', 'permission denied');
select test.throws($$select * from public.price_requests$$, 'select * refusé (colonne token_hash)', 'permission denied');
select test.ok((select count(*) = 1 from (select id, status, supplier_name from public.price_requests) t), 'les autres colonnes sont lisibles');
select test.throws(format($$insert into public.price_requests (id, tenant_id, quote_id, token_hash, supplier_name, title, expires_at) values (gen_random_uuid(), %L, %L, 'x'::bytea, 'F', 'T', now())$$, :'ta', :'q1'), 'pas d''INSERT direct', 'permission denied');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, array[%L]::uuid[])$$, :'q1', :'i3'), 'une ligne de main d''œuvre ne part pas chez un fournisseur', 'invalid_items');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, array[gen_random_uuid()]::uuid[])$$, :'q1'), 'ligne inconnue refusée', 'invalid_items');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, '{}'::uuid[])$$, :'q1'), 'au moins une ligne', 'invalid_items');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 365, array[%L]::uuid[])$$, :'q1', :'i1'), 'validité du lien bornée', 'invalid_expiry');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 5000, false, 14, array[%L]::uuid[])$$, :'q1', :'i1'), 'marge bornée', 'check');
select test.affects(format($$update public.price_requests set note = 'Livraison sous 3 jours' where id = %L$$, :'r1'), 1, 'une demande ouverte se modifie');
reset role;

-- ---------------------------------------------------------------------
-- 2. Fournisseur (anon) : ne voit que désignations, quantités, unités
-- ---------------------------------------------------------------------
select test.anon();
select public.rfq_get(:'tok1')::text as view1 \gset
select test.ok((:'view1'::jsonb ->> 'state') = 'open', 'le fournisseur voit la demande ouverte');
select test.ok(jsonb_array_length(:'view1'::jsonb -> 'lines') = 2, 'il voit les 2 lignes');
-- Les identifiants (uuid) et les horodatages sont aléatoires : on les écarte avant de chercher, sinon « 9999 » ou « 8888 »
-- peut apparaître par hasard dans un uuid ou des microsecondes et rendre le test instable.
select test.ok(regexp_replace(:'view1', '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.+-]+', '', 'g') !~ '9999|8888|Secret|99 99|Villa|unit_price|client', 'aucun prix du devis, aucun client, aucun titre du devis dans ce qu''il voit');
select test.ok((:'view1'::jsonb -> 'company' ->> 'name') = 'Alice BTP SARL', 'il voit le nom de l''entreprise qui demande');
select test.throws($$select public.rfq_get('abc')$$, 'jeton mal formé', 'rfq_not_found');
select test.throws($$select public.rfq_get(repeat('0', 64))$$, 'jeton inconnu', 'rfq_not_found');
select test.throws($$select public.rfq_get(null)$$, 'jeton nul', 'rfq_not_found');
select test.throws($$select * from public.price_requests$$, 'anon ne lit aucune table', 'permission denied');
select test.throws($$select * from public.price_request_lines$$, 'anon ne lit pas les lignes', 'permission denied');
select test.throws($$select * from public.quote_items$$, 'anon ne lit pas les lignes du devis', 'permission denied');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, array[%L]::uuid[])$$, :'q1', :'i1'), 'anon ne crée pas de demande', 'permission denied');
select test.throws(format($$select public.apply_price_request(%L)$$, :'r1'), 'anon n''applique pas de prix', 'permission denied');
reset role;
select test.ok((select position(:'tok1' in (select string_agg(row(p.*)::text, '') from public.price_requests p)) = 0), 'le jeton en clair n''est stocké nulle part dans la demande');

-- ---------------------------------------------------------------------
-- 3. Réponse du fournisseur : validations, une seule fois
-- ---------------------------------------------------------------------
select l.id as l1 from public.price_request_lines l where l.request_id = :'r1' and l.label = 'Ciment CPJ 45' \gset
select l.id as l2 from public.price_request_lines l where l.request_id = :'r1' and l.label like 'Fer%' \gset
select test.anon();
select test.throws(format($$select public.rfq_submit(%L, '[]'::jsonb, 'Moussa', null, null)$$, :'tok1'), 'au moins un prix', 'no_price');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":"abc"}]'::jsonb, 'Moussa')$$, :'tok1', :'l1'), 'prix non numérique refusé', 'invalid_prices');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":-5}]'::jsonb, 'Moussa')$$, :'tok1', :'l1'), 'prix négatif refusé', 'invalid_prices');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":0}]'::jsonb, 'Moussa')$$, :'tok1', :'l1'), 'prix nul refusé', 'invalid_prices');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":12.345}]'::jsonb, 'Moussa')$$, :'tok1', :'l1'), 'plus de 2 décimales refusé', 'invalid_prices');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":10}]'::jsonb, 'Moussa')$$, :'tok1', :'i4'), 'ligne qui n''est pas de la demande', 'invalid_prices');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":10}]'::jsonb, '')$$, :'tok1', :'l1'), 'nom obligatoire', 'invalid_name');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":10}]'::jsonb, 'Moussa', null, current_date - 1)$$, :'tok1', :'l1'), 'validité d''offre passée refusée', 'invalid_validity');
select test.throws(format($$select public.rfq_submit(repeat('1', 64), '[{"id":"%s","price":10}]'::jsonb, 'Moussa')$$, :'l1'), 'mauvais jeton', 'rfq_not_found');
select public.rfq_submit(:'tok1', format('[{"id":"%s","price":8500,"note":"Dangote"},{"id":"%s","price":7200.50}]', :'l1', :'l2')::jsonb, 'Moussa Diallo', 'Offre valable 15 jours', current_date + 15) as ok1 \gset
select test.ok(:'ok1' = 't', 'la réponse du fournisseur est enregistrée');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":1}]'::jsonb, 'Moussa')$$, :'tok1', :'l1'), 'on ne répond qu''une fois', 'rfq_closed');
select (public.rfq_get(:'tok1') ->> 'state') as st \gset
select test.ok(:'st' = 'submitted', 'le fournisseur revoit « réponse envoyée »');
reset role;

select test.login(:'alice');
select test.ok((select status = 'submitted' and responder_name = 'Moussa Diallo' from public.price_requests where id = :'r1'), 'Alice voit la réponse reçue');
select test.ok((select supplier_price = 8500 and supplier_note = 'Dangote' from public.price_request_lines where id = :'l1'), 'prix et note du fournisseur enregistrés');
select test.ok((select unit_price = 9999 from public.quote_items where id = :'i1'), 'le devis n''a PAS changé : rien n''est appliqué sans l''ordre d''Alice');
select test.throws(format($$update public.price_requests set title = 'Autre' where id = %L$$, :'r1'), 'une demande envoyée ne change plus d''intitulé', 'request_frozen');
select test.throws(format($$select public.rotate_price_request_token(%L)$$, :'r1'), 'plus de lien actif après réponse', 'request_not_open');
select test.throws(format($$select public.revoke_price_request(%L)$$, :'r1'), 'on ne révoque pas une réponse reçue', 'request_not_open');

-- ---------------------------------------------------------------------
-- 4. Application au devis
-- ---------------------------------------------------------------------
select test.throws(format($$select public.apply_price_request(%L, 5000)$$, :'r1'), 'marge hors bornes', 'invalid_markup');
select public.apply_price_request(:'r1', 10) as n \gset
select test.ok(:'n' = 2, 'deux lignes mises à jour');
select test.ok((select unit_price = 9350.00 from public.quote_items where id = :'i1'), '8 500 + 10 % = 9 350');
select test.ok((select unit_price = 7920.55 from public.quote_items where id = :'i2'), '7 200,50 + 10 % = 7 920,55');
select test.ok((select unit_price = 5000 and breakdown is not null from public.quote_items where id = :'i4'), 'les autres lignes ne bougent pas');
select test.ok((select subtotal = round((100 * 9350 + 200 * 7920.55 + 10 * 5000) * 1.10, 2) from public.quotes where id = :'q1'), 'les totaux du devis sont recalculés par la base (articles + 10 % de main d''œuvre)');
select test.ok((select status = 'applied' and applied_at is not null and markup_pct = 10 from public.price_requests where id = :'r1'), 'la demande passe en « appliquée »');
select test.throws(format($$select public.apply_price_request(%L)$$, :'r1'), 'on n''applique qu''une fois', 'request_not_submitted');
reset role;

-- ---------------------------------------------------------------------
-- 5. Application automatique, ligne avec sous-détail, devis accepté
-- ---------------------------------------------------------------------
select test.login(:'alice');
select public.create_price_request(:'r2', :'q1', 'Gravière Sud', 'Gravier', null, 0, true, 7, array[:'i4']::uuid[]) as tok2 \gset
reset role;
select l.id as l4 from public.price_request_lines l where l.request_id = :'r2' \gset
select test.anon();
select public.rfq_submit(:'tok2', format('[{"id":"%s","price":6000}]', :'l4')::jsonb, 'Gravière Sud') as ok2 \gset
reset role;
select test.ok((select status = 'applied' from public.price_requests where id = :'r2'), 'application automatique dès la réponse');
select test.ok((select unit_price = 6000 and breakdown is null from public.quote_items where id = :'i4'), 'le prix remplace la ligne (sous-détail effacé)');

-- Devis accepté : verrouillé, la réponse est reçue mais rien n'est appliqué
select test.login(:'alice');
select public.create_price_request(:'r3', :'q1', 'Fournisseur 3', 'Ciment', null, 0, true, 7, array[:'i1']::uuid[]) as tok3 \gset
update public.quotes set status = 'accepted' where id = :'q1';
reset role;
select l.id as l5 from public.price_request_lines l where l.request_id = :'r3' \gset
select test.anon();
select public.rfq_submit(:'tok3', format('[{"id":"%s","price":1}]', :'l5')::jsonb, 'F3') as ok3 \gset
reset role;
select test.ok((select status = 'submitted' from public.price_requests where id = :'r3'), 'devis accepté : réponse reçue mais non appliquée');
select test.ok((select unit_price = 9350 from public.quote_items where id = :'i1'), 'le devis accepté n''a pas bougé');
select test.login(:'alice');
select test.throws(format($$select public.apply_price_request(%L)$$, :'r3'), 'appliquer sur un devis accepté : refusé', 'quote_locked');
select test.ok((select status = 'submitted' from public.price_requests where id = :'r3'), 'la demande reste « reçue » après le refus');
reset role;

-- ---------------------------------------------------------------------
-- 6. Expiration, régénération, révocation
-- ---------------------------------------------------------------------
update public.quotes set status = 'draft' where id = :'q1';
select test.login(:'alice');
select public.create_price_request(:'r4', :'q1', 'Fournisseur 4', 'Fer', null, 0, false, 1, array[:'i2']::uuid[]) as tok4 \gset
reset role;
select l.id as l6 from public.price_request_lines l where l.request_id = :'r4' \gset
update public.price_requests set expires_at = now() - interval '1 hour' where id = :'r4';
select test.anon();
select test.ok((public.rfq_get(:'tok4') ->> 'state') = 'expired' and not (public.rfq_get(:'tok4') ? 'lines'), 'lien expiré : état seul, aucune ligne');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":5}]'::jsonb, 'F4')$$, :'tok4', :'l6'), 'répondre à un lien expiré est refusé', 'rfq_expired');
reset role;

select test.login(:'alice');
select public.rotate_price_request_token(:'r4', 7) as tok4b \gset
reset role;
select test.anon();
select test.throws(format($$select public.rfq_get(%L)$$, :'tok4'), 'l''ancien lien ne marche plus', 'rfq_not_found');
select test.ok((public.rfq_get(:'tok4b') ->> 'state') = 'open', 'le nouveau lien marche (et prolonge)');
reset role;

select test.login(:'alice');
select public.revoke_price_request(:'r4');
reset role;
select test.anon();
select test.ok((public.rfq_get(:'tok4b') ->> 'state') = 'revoked', 'lien révoqué');
select test.throws(format($$select public.rfq_submit(%L, '[{"id":"%s","price":5}]'::jsonb, 'F4')$$, :'tok4b', :'l6'), 'répondre à un lien révoqué est refusé', 'rfq_closed');
reset role;

-- ---------------------------------------------------------------------
-- 7. Étanchéité entre entreprises, lecteurs, suppression
-- ---------------------------------------------------------------------
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.price_requests), 'Bob ne voit aucune demande d''Alice');
select test.ok((select count(*) = 0 from public.price_request_lines), 'Bob ne voit aucune ligne d''Alice');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, array[%L]::uuid[])$$, :'q1', :'i1'), 'Bob ne peut pas demander de prix sur le devis d''Alice', 'quote_not_found');
select test.throws(format($$select public.apply_price_request(%L)$$, :'r3'), 'Bob ne peut pas appliquer', 'request_not_found');
select test.throws(format($$select public.rotate_price_request_token(%L)$$, :'r4'), 'Bob ne peut pas régénérer', 'request_not_found');
select test.throws(format($$select public.revoke_price_request(%L)$$, :'r4'), 'Bob ne peut pas révoquer', 'request_not_found');
select test.affects(format($$delete from public.price_requests where id = %L$$, :'r1'), 0, 'Bob ne peut pas supprimer');
reset role;

select test.login(:'vic');
select test.ok((select count(*) >= 3 from public.price_requests), 'un lecteur voit les demandes');
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'F', 'T', null, 0, false, 14, array[%L]::uuid[])$$, :'q1', :'i1'), 'un lecteur ne crée pas de demande', 'quote_not_found');
select test.affects(format($$delete from public.price_requests where id = %L$$, :'r1'), 0, 'un lecteur ne supprime pas');
reset role;

select test.login(:'alice');
select test.affects(format($$delete from public.price_requests where id = %L$$, :'r1'), 1, 'Alice supprime une demande');
select test.ok((select count(*) = 0 from public.price_request_lines where request_id = :'r1'), 'ses lignes disparaissent avec elle');
select test.ok((select count(*) = 1 from public.audit_log where entity = 'price_requests' and action = 'price_requests.delete' and entity_id = :'r1'), 'la suppression est tracée');
select test.ok((select count(*) >= 5 from public.audit_log where action in ('price_requests.create', 'price_requests.submit', 'price_requests.apply')), 'création, réponse et application sont tracées');
-- supprimer une ligne du devis ne casse pas la demande (la ligne de la demande devient « orpheline »)
delete from public.quote_items where id = :'i2';
select test.ok((select item_id is null from public.price_request_lines where request_id = :'r4'), 'ligne de devis supprimée : la demande reste lisible');
reset role;

select '=== TESTS 0015 : PASSÉS ===' as result;
rollback;
