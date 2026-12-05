-- =====================================================================
--  Tests de la migration 0009 : main d'œuvre isolée des articles (fixe ou % des articles)
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/labor_lines.sql
--  Les cas A, B, C sont les mêmes que dans packages/core/src/labor.test.ts (TS et SQL : mêmes montants).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set qa '11111111-1111-4111-8111-111111111111'
\set qb '22222222-2222-4222-8222-222222222222'
\set qc '33333333-3333-4333-8333-333333333333'
\set qd '44444444-4444-4444-8444-444444444444'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test');
select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
reset role;
update public.tenants set plan_code = 'pro' where id = :'ta';

-- ---------------------------------------------------------------------
-- Cas A : articles 490 000 ; main d'œuvre 30 % (147 000) + fixe 3 × 25 000 ; remise 10 % ; TVA 18 %
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, discount_pct, created_by) values (:'qa', :'ta', 'Villa', 18, 10, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, kind, pct) values
  (:'ta', :'qa', 1, 'Fouilles', 'm3', 10, 4000, 'article', null),
  (:'ta', :'qa', 2, 'Béton', 'm3', 5, 90000, 'article', null),
  (:'ta', :'qa', 3, 'Main d''œuvre (30 %)', '%', 1, 0, 'labor', 30),
  (:'ta', :'qa', 4, 'Maçons', 'jour', 3, 25000, 'labor', null);
select test.ok((select subtotal = 712000 and discount_amount = 71200 and tax_amount = 115344 and total = 756144 from public.quotes where id = :'qa'),
               'cas A : sous-total, remise, TVA et total (articles + main d''œuvre fixe + 30 % des articles)');

-- Les articles qui changent font bouger la main d'œuvre en pourcentage (recalcul par le trigger)
update public.quote_items set qty = 6 where quote_id = :'qa' and label = 'Béton';
select test.ok((select subtotal = 40000 + 540000 + 174000 + 75000 from public.quotes where id = :'qa'),
               'le % suit les articles : 30 % de 580 000 = 174 000');
-- Supprimer la ligne en % : retour au calcul sans elle
delete from public.quote_items where quote_id = :'qa' and pct is not null;
select test.ok((select subtotal = 40000 + 540000 + 75000 from public.quotes where id = :'qa'), 'ligne en % supprimée : le total se recalcule');

-- ---------------------------------------------------------------------
-- Cas B : arrondi moitié vers le haut ; cas C : pourcentage sans article
-- ---------------------------------------------------------------------
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'qb', :'ta', 'Arrondis', 0, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price, kind, pct) values
  (:'ta', :'qb', 1, 'Article', 1, 333.33, 'article', null),
  (:'ta', :'qb', 2, 'MO 12,5 %', 1, 0, 'labor', 12.5);
select test.ok((select subtotal = 333.33 + 41.67 from public.quotes where id = :'qb'), 'cas B : 12,5 % de 333,33 = 41,67 (41,66625 arrondi)');
update public.quote_items set unit_price = 10 where quote_id = :'qb' and kind = 'article';
update public.quote_items set pct = 0.05 where quote_id = :'qb' and kind = 'labor';
select test.ok((select subtotal = 10.01 from public.quotes where id = :'qb'), 'cas B : 0,05 % de 10 = 0,005 → 0,01 (moitié vers le haut)');
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'qc', :'ta', 'Sans article', 0, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price, kind, pct) values (:'ta', :'qc', 1, 'MO 30 %', 1, 0, 'labor', 30);
select test.ok((select subtotal = 0 from public.quotes where id = :'qc'), 'cas C : pourcentage sans article = 0');

-- Une main d'œuvre en % ne s'applique jamais à une autre main d'œuvre
insert into public.quotes (id, tenant_id, title, tva_rate, created_by) values (:'qd', :'ta', 'Cascade', 0, :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, qty, unit_price, kind, pct) values
  (:'ta', :'qd', 1, 'Article', 1, 1000, 'article', null),
  (:'ta', :'qd', 2, 'MO fixe', 1, 500, 'labor', null),
  (:'ta', :'qd', 3, 'MO 10 %', 1, 0, 'labor', 10);
select test.ok((select subtotal = 1600 from public.quotes where id = :'qd'), 'le % porte sur les articles seulement (1 000 + 500 + 100)');

-- ---------------------------------------------------------------------
-- Contraintes
-- ---------------------------------------------------------------------
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label, kind) values (%L, %L, 'x', 'service')$$, :'ta', :'qd'),
                   'type de ligne inconnu refusé', 'quote_items_kind_check');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label, kind, pct) values (%L, %L, 'x', 'article', 10)$$, :'ta', :'qd'),
                   'un article ne peut pas avoir de pourcentage', 'quote_items_pct_only_labor');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label, kind, pct) values (%L, %L, 'x', 'labor', -1)$$, :'ta', :'qd'),
                   'pourcentage négatif refusé', 'quote_items_pct_check');
select test.throws(format($$insert into public.quote_items (tenant_id, quote_id, label, kind, pct) values (%L, %L, 'x', 'labor', 1000.01)$$, :'ta', :'qd'),
                   'pourcentage au-delà de 1000 refusé', 'quote_items_pct_check');
select test.throws(format($$update public.quote_items set kind = 'article' where quote_id = %L and pct is not null$$, :'qd'),
                   'passer en article une ligne qui a un pourcentage est refusé', 'quote_items_pct_only_labor');

-- ---------------------------------------------------------------------
-- Duplication et modèle : la main d'œuvre ne redevient jamais un article
-- ---------------------------------------------------------------------
select public.duplicate_quote(:'qd', '55555555-5555-4555-8555-555555555555', 'Copie') as dup \gset
select test.ok((select count(*) = 3 and count(*) filter (where kind = 'labor') = 2 and count(*) filter (where pct = 10) = 1
                  from public.quote_items where quote_id = :'dup'),
               'la copie garde le type de ligne et le pourcentage');
select test.ok((select subtotal = 1600 from public.quotes where id = :'dup'), 'la copie a le même total');
select public.save_quote_as_template(:'qd', 'Modèle MO', 'maçonnerie') as tpl \gset
select test.ok((select count(*) = 3 and count(*) filter (where kind = 'labor') = 2 and count(*) filter (where pct = 10) = 1
                  from public.quote_template_items where template_id = :'tpl'),
               'le modèle garde le type de ligne et le pourcentage');

-- Devis accepté : figé (la main d'œuvre aussi)
update public.quotes set status = 'accepted' where id = :'qd';
select test.throws(format($$update public.quote_items set pct = 50 where quote_id = %L and pct is not null$$, :'qd'),
                   'main d''œuvre d''un devis accepté non modifiable', 'quote_locked');
reset role;

-- Droits : kind et pct modifiables par le client, comme les autres colonnes de saisie
select test.ok(has_column_privilege('authenticated', 'public.quote_items', 'kind', 'INSERT')
               and has_column_privilege('authenticated', 'public.quote_items', 'pct', 'UPDATE')
               and not has_column_privilege('anon', 'public.quote_items', 'pct', 'SELECT'),
               'droits colonne : kind/pct écrits par authenticated, rien pour anon');

select '=== TESTS 0009 : PASSÉS ===' as result;
rollback;
