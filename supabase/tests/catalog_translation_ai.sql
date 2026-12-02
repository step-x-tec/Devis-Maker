-- =====================================================================
--  Tests de la migration 0003 : bibliothèque, glossaire, traductions, crédits IA, duplication de devis
--  Lancer :  psql -v ON_ERROR_STOP=1 -d <db> -f supabase/tests/catalog_translation_ai.sql
--  Exécuté dans une transaction annulée à la fin (ROLLBACK).
-- =====================================================================
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set bob   '00000000-0000-0000-0000-00000000000b'
\set carol '00000000-0000-0000-0000-00000000000c'
\set q1    '11111111-1111-4111-8111-111111111111'
\set q2    '22222222-2222-4222-8222-222222222222'
\set q3    '33333333-3333-4333-8333-333333333333'
\set hash  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'

begin;

\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'bob', 'bob@test'), (:'carol', 'carol@test');

select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
reset role;
select test.login(:'bob');
select public.create_tenant('Bob Construction') as tb \gset
reset role;

-- Alice : plan Pro ; Carol : lectrice chez Alice
update public.tenants set plan_code = 'pro' where id = :'ta';
insert into public.memberships (tenant_id, user_id, role) values (:'ta', :'carol', 'viewer');

-- ---------------------------------------------------------------------
-- 1. Duplication de devis
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quotes (id, tenant_id, title, tva_rate, discount_pct, valid_until, notes, created_by)
  values (:'q1', :'ta', 'Villa R+1', 18, 10, current_date + 30, 'Acompte 40 %', :'alice');
insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price) values
  (:'ta', :'q1', 1, 'Fouilles en rigole', 'm3', 12.5, 4000),
  (:'ta', :'q1', 2, 'Béton armé dosé à 350 kg', 'm3', 8, 95000);

select public.duplicate_quote(:'q1', :'q2', 'Villa R+1 (copie)') as dup \gset
select test.ok(:'dup' = :'q2', 'duplicate_quote renvoie l''identifiant demandé');
select test.ok((select status = 'draft' and title = 'Villa R+1 (copie)' and valid_until is null and created_by = :'alice'::uuid
                  and number <> (select number from public.quotes where id = :'q1')
                  from public.quotes where id = :'q2'),
               'le double est un brouillon, renuméroté, sans date de validité');
select test.ok((select count(*) from public.quote_items where quote_id = :'q2') = 2, 'les 2 lignes sont copiées');
select test.ok((select count(*) = 1 from public.quotes a join public.quotes b on b.id = :'q1'
                 where a.id = :'q2' and a.total > 0 and a.subtotal = b.subtotal and a.discount_amount = b.discount_amount
                   and a.tax_amount = b.tax_amount and a.total = b.total),
               'les montants recalculés par le serveur sont identiques à l''original');
select test.ok((select tva_rate = 18 and discount_pct = 10 and notes = 'Acompte 40 %' from public.quotes where id = :'q2'),
               'taux, remise et conditions sont repris');

-- Un devis ACCEPTÉ peut être dupliqué ; le double redevient modifiable
update public.quotes set status = 'accepted' where id = :'q1';
select public.duplicate_quote(:'q1', :'q3') as dup3 \gset
select test.ok((select status = 'draft' from public.quotes where id = :'q3'), 'dupliquer un devis accepté donne un brouillon');
select test.affects(format($$update public.quote_items set qty = 99 where quote_id = %L$$, :'q3'), 2, 'les lignes du double sont modifiables');
select test.throws(format($$update public.quote_items set qty = 99 where quote_id = %L$$, :'q1'),
                   'les lignes de l''original accepté restent verrouillées', 'quote_locked');
reset role;

select test.login(:'bob');
select test.throws(format($$select public.duplicate_quote(%L)$$, :'q1'),
                   'bob ne peut pas dupliquer le devis de alice', 'quote_not_found');
reset role;

select test.login(:'carol');
select test.throws(format($$select public.duplicate_quote(%L)$$, :'q1'),
                   'un lecteur ne peut pas dupliquer', 'row-level security');
reset role;

select test.anon();
select test.throws(format($$select public.duplicate_quote(%L)$$, :'q1'), 'anon ne peut pas dupliquer', 'permission denied');
reset role;

-- La limite du plan s'applique aussi à la duplication (Bob est en plan Gratuit : 3 devis)
select test.login(:'bob');
insert into public.quotes (tenant_id, title, created_by) values (:'tb', 'B1', :'bob'), (:'tb', 'B2', :'bob'), (:'tb', 'B3', :'bob');
select id as bq from public.quotes where tenant_id = :'tb' and title = 'B1' \gset
select test.throws(format($$select public.duplicate_quote(%L)$$, :'bq'),
                   'la duplication respecte la limite du plan', 'plan_limit_reached');
reset role;

-- ---------------------------------------------------------------------
-- 2. Bibliothèque d'articles
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.catalog_items (tenant_id, label, unit, unit_price, category) values (:'ta', 'Parpaing de 15', 'u', 450, 'Maçonnerie');
select test.ok((select count(*) from public.catalog_items) = 1, 'alice enregistre un article');
select test.throws(format($$insert into public.catalog_items (tenant_id, label, unit) values (%L, '  PARPAING de 15 ', 'U')$$, :'ta'),
                   'doublon (casse et espaces ignorés) refusé', 'catalog_items_dedupe');
insert into public.catalog_items (tenant_id, label, unit, unit_price) values (:'ta', 'Parpaing de 15', 'palette', 62000);
select test.ok((select count(*) from public.catalog_items) = 2, 'même désignation, autre unité : autorisé');
select test.affects(format($$update public.catalog_items set unit_price = 480, label_en = 'Hollow concrete block 15 cm' where tenant_id = %L and unit = 'u'$$, :'ta'),
                    1, 'alice modifie prix et traduction');
select test.throws(format($$update public.catalog_items set tenant_id = %L$$, :'tb'),
                   'un article ne peut pas changer d''entreprise', 'permission denied');
select test.throws(format($$insert into public.catalog_items (tenant_id, label, unit_price) values (%L, 'Négatif', -5)$$, :'ta'),
                   'prix négatif refusé', 'check constraint');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.catalog_items) = 0, 'bob ne voit pas la bibliothèque de alice');
select test.throws(format($$insert into public.catalog_items (tenant_id, label) values (%L, 'Intrus')$$, :'ta'),
                   'bob ne peut pas écrire dans la bibliothèque de alice', 'row-level security');
select test.affects(format($$delete from public.catalog_items where tenant_id = %L$$, :'ta'), 0, 'bob ne peut pas supprimer ses articles');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.catalog_items) = 2, 'un lecteur voit la bibliothèque');
select test.throws(format($$insert into public.catalog_items (tenant_id, label) values (%L, 'Lecteur')$$, :'ta'),
                   'un lecteur ne peut pas écrire', 'row-level security');
select test.affects($$update public.catalog_items set unit_price = 1$$, 0, 'un lecteur ne peut pas modifier');
reset role;

-- ---------------------------------------------------------------------
-- 3. Glossaire d'entreprise
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.tenant_glossary (tenant_id, source, target) values (:'ta', 'chaînage', 'tie beam');
select test.throws(format($$insert into public.tenant_glossary (tenant_id, source, target) values (%L, ' CHAÎNAGE', 'ring beam')$$, :'ta'),
                   'terme en double refusé', 'tenant_glossary_dedupe');
select test.throws(format($$insert into public.tenant_glossary (tenant_id, lang, source, target) values (%L, 'fr', 'a', 'b')$$, :'ta'),
                   'langue non prévue refusée', 'check constraint');
reset role;
select test.login(:'bob');
select test.ok((select count(*) from public.tenant_glossary) = 0, 'bob ne voit pas le glossaire de alice');
reset role;

-- Plafond de 500 termes par entreprise
select 500 - count(*) as n from public.tenant_glossary where tenant_id = :'ta' \gset
insert into public.tenant_glossary (tenant_id, source, target)
  select :'ta', 'terme' || g, 'term' || g from generate_series(1, :n) g;
select test.login(:'alice');
select test.throws(format($$insert into public.tenant_glossary (tenant_id, source, target) values (%L, 'de trop', 'one too many')$$, :'ta'),
                   'plafond de 500 termes', 'row_cap_reached');
reset role;

-- ---------------------------------------------------------------------
-- 4. Traductions de devis
-- ---------------------------------------------------------------------
select test.login(:'alice');
insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash, model)
  values (:'q1', :'ta', 'en', '{"title":"Villa G+1","notes":null,"items":[]}', :'hash', 'openai/gpt-oss-120b');
select test.ok((select count(*) from public.quote_translations) = 1, 'traduction enregistrée sur un devis ACCEPTÉ (non verrouillée)');
select test.affects(format($$update public.quote_translations set reviewed = true where quote_id = %L$$, :'q1'), 1,
                    'traduction relue et validée');
select test.throws(format($$insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash) values (%L, %L, 'en', '{}', 'xyz')$$, :'q2', :'ta'),
                   'empreinte invalide refusée', 'check constraint');
select test.throws(format($$insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash) values (%L, %L, 'fr', '{}', %L)$$, :'q2', :'ta', :'hash'),
                   'langue non prévue refusée (traductions)', 'check constraint');
select test.throws(format($$insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash) values (%L, %L, 'en', '[]', %L)$$, :'q2', :'ta', :'hash'),
                   'le contenu doit être un objet JSON', 'check constraint');
select test.throws(format($$update public.quote_translations set tenant_id = %L$$, :'tb'),
                   'tenant_id non modifiable', 'permission denied');
reset role;

select test.login(:'bob');
select test.ok((select count(*) from public.quote_translations) = 0, 'bob ne voit pas les traductions de alice');
select test.throws(format($$insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash) values (%L, %L, 'en', '{}', %L)$$, :'q2', :'tb', :'hash'),
                   'bob ne peut pas rattacher une traduction au devis de alice', 'foreign key');
select test.throws(format($$insert into public.quote_translations (quote_id, tenant_id, lang, content, source_hash) values (%L, %L, 'en', '{}', %L)$$, :'q2', :'ta', :'hash'),
                   'bob ne peut pas écrire dans le tenant de alice', 'row-level security');
reset role;

select test.login(:'carol');
select test.ok((select count(*) from public.quote_translations) = 1, 'un lecteur voit les traductions');
select test.affects($$update public.quote_translations set reviewed = false$$, 0, 'un lecteur ne peut pas modifier une traduction');
reset role;

-- Supprimer le devis supprime sa traduction (cascade)
select test.ok((select count(*) from public.quote_translations where quote_id = :'q1') = 1, 'avant suppression : 1 traduction');
delete from public.quotes where id = :'q1';
select test.ok((select count(*) from public.quote_translations where quote_id = :'q1') = 0, 'cascade : traduction supprimée avec le devis');

-- ---------------------------------------------------------------------
-- 5. Crédits IA
-- ---------------------------------------------------------------------
-- Plan Starter : 5 crédits par mois
update public.tenants set plan_code = 'starter' where id = :'ta';
select test.login(:'alice');
select public.ai_consume(:'ta', 'translate_quote') as ev1 \gset
select public.ai_consume(:'ta', 'translate_quote') \gset
select public.ai_consume(:'ta', 'translate_quote') \gset
select public.ai_consume(:'ta', 'translate_quote') \gset
select public.ai_consume(:'ta', 'translate_quote') \gset
select test.ok((public.ai_credits(:'ta') ->> 'used')::int = 5 and (public.ai_credits(:'ta') ->> 'remaining')::int = 0, '5 crédits consommés, 0 restant');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'le 6e crédit est refusé', 'ai_quota_exceeded');

select test.ok(public.ai_refund(:'ev1'::uuid) is true, 'remboursement du crédit échoué');
select test.ok(public.ai_refund(:'ev1'::uuid) is false, 'un crédit ne se rembourse qu''une fois');
select test.ok((public.ai_credits(:'ta') ->> 'remaining')::int = 1, 'après remboursement : 1 crédit restant');
select public.ai_consume(:'ta', 'translate_quote') as ev6 \gset
reset role;

select test.login(:'bob');
select test.ok(public.ai_refund(:'ev6'::uuid) is false, 'bob ne peut pas rembourser le crédit de alice');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'bob ne peut pas consommer les crédits de alice', 'forbidden');
select test.throws(format($$select public.ai_credits(%L)$$, :'ta'), 'bob ne peut pas lire les crédits de alice', 'forbidden');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'tb'), 'plan Gratuit : aucun crédit IA', 'ai_quota_exceeded');
reset role;

select test.login(:'carol');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'un lecteur ne peut pas consommer de crédit', 'forbidden');
reset role;

select test.anon();
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'anon ne peut pas consommer de crédit', 'permission denied');
reset role;

select test.login(:'alice');
select test.throws($$select * from public.ai_usage_events$$, 'la table des crédits est illisible côté client', 'permission denied');
select test.throws(format($$insert into public.ai_usage_events (tenant_id, user_id, kind) values (%L, %L, 'translate_quote')$$, :'ta', :'alice'),
                   'on ne peut pas s''inscrire des crédits à la main', 'permission denied');
select test.throws(format($$select public.ai_consume(%L, 'autre')$$, :'ta'), 'type d''usage inconnu refusé', 'invalid_kind');
reset role;

select test.ok((select count(*) from public.audit_log where tenant_id = :'ta' and action = 'ai.translate_quote') = 6, 'chaque crédit consommé est tracé dans l''audit');

-- Abonnement expiré => retour au plan Gratuit => plus de crédits
update public.tenants set plan_code = 'pro', plan_expires_at = now() - interval '1 day' where id = :'ta';
select test.login(:'alice');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'abonnement expiré : plus de crédits', 'ai_quota_exceeded');
reset role;

-- Compte suspendu : aucun crédit
update public.tenants set plan_expires_at = null, suspended_at = now() where id = :'ta';
select test.login(:'alice');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'compte suspendu : crédits refusés', 'forbidden');
reset role;

-- Plan illimité : le plafond journalier de sécurité s'applique quand même
update public.tenants set plan_code = 'enterprise', suspended_at = null where id = :'ta';
insert into public.ai_usage_events (tenant_id, user_id, kind)
  select :'ta', :'alice', 'translate_quote' from generate_series(1, 200);
select test.login(:'alice');
select test.throws(format($$select public.ai_consume(%L, 'translate_quote')$$, :'ta'), 'plafond journalier même en illimité', 'ai_daily_cap');
reset role;

-- ---------------------------------------------------------------------
-- 6. Contrôles structurels
-- ---------------------------------------------------------------------
select test.ok((select count(*) from information_schema.role_table_grants
                 where grantee in ('anon', 'public') and table_schema = 'public' and table_name in
                   ('catalog_items', 'tenant_glossary', 'quote_translations', 'ai_usage_events')) = 0,
               'anon n''a aucun droit sur les nouvelles tables');
select test.ok((select count(*) from information_schema.role_table_grants
                 where grantee = 'authenticated' and table_schema = 'public' and table_name = 'ai_usage_events') = 0,
               'authenticated n''a aucun droit sur ai_usage_events');

rollback;
\echo
\echo '=== TESTS CATALOGUE / TRADUCTION / IA PASSÉS ==='
