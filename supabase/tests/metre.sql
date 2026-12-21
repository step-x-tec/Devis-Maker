-- =====================================================================
--  Tests de la migration 0018 : métré d'une ligne de devis (quote_items.metre)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/metre.sql
--  Le calcul de la quantité vit côté client (packages/core/src/metre.ts) : la base ne fait que garder le détail, borné,
--  et refuser de le modifier sur un devis accepté. Les totaux continuent de lire `qty` et `unit_price` seulement.
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set qm '77777777-7777-4777-8777-777777777777'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test');
select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
select test.login(:'bob');
select public.create_tenant('Bob BTP') as tb \gset
reset role;
update public.tenants set plan_code = 'pro' where id in (:'ta', :'tb');

select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, discount_pct, created_by) values (:'qm', :'ta', 'Villa', 18, 0, :'alice');
insert into public.quote_items (id, tenant_id, quote_id, position, label, unit, qty, unit_price, metre) values
  ('88888888-8888-4888-8888-888888888881', :'ta', :'qm', 1, 'Enduit mur', 'm²', 31.23, 2000,
   '{"v":1,"rows":[{"label":"Mur","sign":1,"n":null,"l":12,"w":null,"h":3},{"label":"Porte","sign":-1,"n":1,"l":0.9,"w":null,"h":2.1}]}'),
  ('88888888-8888-4888-8888-888888888882', :'ta', :'qm', 2, 'Sans métré', 'u', 2, 1000, null);

-- Le total ne lit que qty × prix : 31,23 × 2000 + 2 × 1000 = 64 460 (le métré n'a aucune autorité sur les montants)
select test.ok((select subtotal = 64460 from public.quotes where id = :'qm'), 'les totaux viennent de la quantité, pas du métré');

-- Borné : objet obligatoire, au plus 60 lignes, 16 Ko
select test.throws(format($$update public.quote_items set metre = '[]'::jsonb where id = %L$$, '88888888-8888-4888-8888-888888888882'),
                   'un tableau à la racine est refusé', 'quote_items_metre_check');
select test.throws(format($$update public.quote_items set metre = '"texte"'::jsonb where id = %L$$, '88888888-8888-4888-8888-888888888882'),
                   'un texte est refusé', 'quote_items_metre_check');
select test.throws(format($$update public.quote_items set metre = %L::jsonb where id = %L$$,
                          (select jsonb_build_object('v', 1, 'rows', jsonb_agg(jsonb_build_object('label', 'x', 'sign', 1, 'l', 1))) from generate_series(1, 61))::text,
                          '88888888-8888-4888-8888-888888888882'),
                   '61 lignes de métré refusées', 'quote_items_metre_check');
select test.ok((select count(*) = 1 from (select 1 from public.quote_items where id = '88888888-8888-4888-8888-888888888881' and jsonb_array_length(metre -> 'rows') = 2) t),
               'un métré de 2 lignes est gardé tel quel');

-- Modification d'un devis brouillon : permise ; on peut aussi retirer le métré
update public.quote_items set metre = '{"v":1,"rows":[]}' where id = '88888888-8888-4888-8888-888888888881';
update public.quote_items set metre = null where id = '88888888-8888-4888-8888-888888888881';
select test.ok((select metre is null from public.quote_items where id = '88888888-8888-4888-8888-888888888881'), 'le métré se retire');
update public.quote_items set metre = '{"v":1,"rows":[{"label":"Mur","sign":1,"n":null,"l":12,"w":null,"h":3}]}' where id = '88888888-8888-4888-8888-888888888881';

-- Duplication : le métré est recopié
select public.duplicate_quote(:'qm', '99999999-9999-4999-8999-999999999999', 'Copie') as dup \gset
select test.ok((select count(*) filter (where metre is not null) = 1 from public.quote_items where quote_id = :'dup'), 'la copie garde le métré de la ligne');

-- Pro forma : l'instantané n'embarque pas le métré (liste explicite de colonnes)
insert into public.proformas (id, tenant_id, quote_id, created_by) values ('66666666-6666-4666-8666-666666666667', :'ta', :'qm', :'alice');
update public.proformas set status = 'issued' where id = '66666666-6666-4666-8666-666666666667';
select test.ok((select not exists (select 1 from jsonb_array_elements(snapshot -> 'items') e where e ? 'metre')
                  from public.proformas where id = '66666666-6666-4666-8666-666666666667'),
               'pro forma : aucun métré dans l''instantané');

-- Isolation : une autre entreprise ne voit ni ne modifie le métré
select test.login(:'bob');
select test.ok((select count(*) = 0 from public.quote_items where metre is not null), 'Bob ne voit aucun métré d''Alice');
with u as (update public.quote_items set metre = null where id = '88888888-8888-4888-8888-888888888881' returning 1)
select test.ok((select count(*) = 0 from u), 'Bob ne peut pas modifier le métré d''Alice');

-- Devis accepté : métré figé comme le reste de la ligne
select test.login(:'alice');
update public.quotes set status = 'accepted' where id = :'qm';
select test.throws(format($$update public.quote_items set metre = null where id = %L$$, '88888888-8888-4888-8888-888888888881'),
                   'métré non modifiable sur un devis accepté', 'quote_locked');
reset role;

select test.ok(has_column_privilege('authenticated', 'public.quote_items', 'metre', 'INSERT')
               and has_column_privilege('authenticated', 'public.quote_items', 'metre', 'UPDATE')
               and not has_column_privilege('anon', 'public.quote_items', 'metre', 'SELECT')
               and not has_column_privilege('anon', 'public.quote_items', 'metre', 'INSERT')
               and not has_column_privilege('anon', 'public.quote_items', 'metre', 'UPDATE'),
               'droits colonne : écrit par authenticated, rien pour anon');

select '=== TESTS 0018 : PASSÉS ===' as result;
rollback;
