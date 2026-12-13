-- =====================================================================
--  Tests de la migration 0017 : articles « fournis par le client »
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/client_supplied.sql
--  Le cas D est le même que dans packages/core/src/client-supplied.test.ts (TS et SQL : mêmes montants).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set qd '44444444-4444-4444-8444-444444444444'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test');
select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, discount_pct, created_by) values (:'qd', :'ta', 'Villa', 18, 10, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, kind, pct, client_supplied) values
  (:'ta', :'qd', 1, 'Fers (apportés par le client)', 'kg', 10, 4000, 'article', null, true),
  (:'ta', :'qd', 2, 'Béton', 'm3', 5, 90000, 'article', null, false),
  (:'ta', :'qd', 3, 'Main d''œuvre (30 %)', '%', 1, 0, 'labor', 30, false),
  (:'ta', :'qd', 4, 'Maçons', 'jour', 3, 25000, 'labor', null, false);

-- Cas D : la ligne fournie par le client ne compte ni dans le total ni dans la base du % de main d'œuvre
select test.ok((select subtotal = 660000 and discount_amount = 66000 and tax_amount = 106920 and total = 700920 from public.quotes where id = :'qd'),
               'cas D : articles 450 000 + 30 % (135 000) + fixe 75 000, remise 10 %, TVA 18 %');

-- Décocher la case : la ligne redevient comptée
update public.quote_items set client_supplied = false where quote_id = :'qd' and label like 'Fers%';
select test.ok((select subtotal = 40000 + 450000 + 147000 + 75000 from public.quotes where id = :'qd'), 'case décochée : 40 000 de plus, le % suit (30 % de 490 000 = 147 000)');
update public.quote_items set client_supplied = true where quote_id = :'qd' and label like 'Fers%';
select test.ok((select subtotal = 660000 from public.quotes where id = :'qd'), 'case recochée : retour à 660 000');

-- Contrainte : seule une ligne « article » peut être fournie par le client
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label, kind, client_supplied) values (%L, %L, 'x', 'labor', true)$$, :'ta', :'qd'),
                   'une main d''œuvre ne peut pas être fournie par le client', 'quote_items_supplied_only_article');

-- Duplication : l'indicateur et le total sont recopiés
select public.duplicate_quote(:'qd', '55555555-5555-4555-8555-555555555555', 'Copie') as dup \gset
select test.ok((select count(*) filter (where client_supplied) = 1 from public.quote_items where quote_id = :'dup'), 'la copie garde la ligne fournie par le client');
select test.ok((select total = 700920 from public.quotes where id = :'dup'), 'la copie a le même total');

-- Demande de prix fournisseur : une ligne fournie par le client est refusée, un article normal passe
select test.throws(format($$select public.create_price_request(gen_random_uuid(), %L, 'Quincaillerie', 'Prix', null, 0, false, 14, array[%L]::uuid[])$$,
                          :'qd', (select id from public.quote_items where quote_id = :'qd' and client_supplied)),
                   'demande de prix sur une ligne fournie par le client refusée', 'invalid_items');
select test.ok(length(public.create_price_request(gen_random_uuid(), :'qd', 'Quincaillerie', 'Prix', null, 0, false, 14,
                        array[(select id from public.quote_items where quote_id = :'qd' and label = 'Béton')])) = 64,
               'demande de prix sur un article normal : jeton de 64 caractères');

-- Pro forma : l'instantané garde l'indicateur et le total figé exclut la ligne
insert into public.proformas (id, tenant_id, quote_id, created_by) values ('66666666-6666-4666-8666-666666666666', :'ta', :'qd', :'alice');
update public.proformas set status = 'issued' where id = '66666666-6666-4666-8666-666666666666';
select test.ok((select total = 700920
                   and (select count(*) from jsonb_array_elements(snapshot -> 'items') e where (e ->> 'client_supplied')::boolean) = 1
                  from public.proformas where id = '66666666-6666-4666-8666-666666666666'),
               'pro forma : total figé sans la ligne, indicateur gardé dans l''instantané');

-- Devis accepté : la case est figée comme le reste
update public.quotes set status = 'accepted' where id = :'qd';
select test.throws(format($$update public.quote_items set client_supplied = false where quote_id = %L and client_supplied$$, :'qd'),
                   'case non modifiable sur un devis accepté', 'quote_locked');
reset role;

select test.ok(has_column_privilege('authenticated', 'public.quote_items', 'client_supplied', 'INSERT')
               and has_column_privilege('authenticated', 'public.quote_items', 'client_supplied', 'UPDATE')
               and not has_column_privilege('anon', 'public.quote_items', 'client_supplied', 'SELECT'),
               'droits colonne : écrit par authenticated, rien pour anon');

select '=== TESTS 0017 : PASSÉS ===' as result;
rollback;
