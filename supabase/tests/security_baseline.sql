-- =====================================================================
--  Socle de sécurité « figé » : listes exactes des droits.
--  Toute nouvelle fonction exposée, toute colonne rendue modifiable, toute table nouvelle fait ÉCHOUER ce test :
--  il faut alors le mettre à jour VOLONTAIREMENT, en relisant le changement. C'est le but.
-- =====================================================================
\set ON_ERROR_STOP on
\ir helpers.sql
begin;
-- Noms toujours qualifiés dans les résultats (indépendants du search_path de la session)
set local search_path = pg_catalog;

-- ---------------------------------------------------------------------
-- 1. Fonctions exécutables par un utilisateur connecté (liste exacte)
-- ---------------------------------------------------------------------
select test.ok(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and has_function_privilege('authenticated', p.oid, 'execute'))
  = array[
    -- helpers des policies RLS (exécutés avec les droits de l'appelant)
    'private.can_write(uuid)',
    'private.has_role(uuid,public.tenant_role[])',
    'private.is_member(uuid)',
    'private.is_platform_admin()',
    -- RPC voulues
    'public.admin_dashboard_stats()',
    'public.admin_generate_license_keys(text,integer,integer)',
    'public.admin_grant_plan(uuid,text,integer,text)',
    'public.admin_list_tenants(integer,integer)',
    'public.admin_revoke_license_key(uuid)',
    'public.admin_set_tenant_suspended(uuid,boolean,text)',
    'public.ai_consume(uuid,text)',
    'public.ai_credits(uuid)',
    'public.ai_refund(uuid)',
    'public.am_i_platform_admin()',
    'public.apply_price_request(uuid,numeric)',
    'public.convert_proforma(uuid,uuid)',
    'public.create_price_request(uuid,uuid,text,text,text,numeric,boolean,integer,uuid[])',
    'public.create_tenant(text,text,text)',
    'public.duplicate_quote(uuid,uuid,text)',
    'public.receive_payment(uuid,numeric,text,date,text,text,text,uuid)',
    'public.redeem_license(uuid,text)',
    'public.revoke_price_request(uuid)',
    'public.rfq_get(text)',
    'public.rfq_submit(text,jsonb,text,text,date)',
    'public.rotate_price_request_token(uuid,integer)',
    'public.save_quote_as_template(uuid,text,text,uuid)'
  ]::text[],
  'liste exacte des fonctions exécutables par authenticated');

-- Seule exception voulue (migration 0015) : le fournisseur sans compte lit et répond à UNE demande de prix grâce à un jeton secret
select test.ok(
  (select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute'))
  = array['public.rfq_get(text)', 'public.rfq_submit(text,jsonb,text,text,date)']::text[],
  'anon : seules rfq_get et rfq_submit (accès par jeton secret) sont exécutables');

-- PUBLIC (tout le monde) n'a EXECUTE sur aucune fonction de nos schémas
select test.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname in ('public', 'private')
                   and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                                where a.grantee = 0 and a.privilege_type = 'EXECUTE')) = 0,
               'PUBLIC n''a EXECUTE sur aucune fonction');

-- Une fonction créée DEMAIN, sans GRANT, n'est exécutable par personne d'autre que son propriétaire
create function public.zz_future_fn() returns int language sql as 'select 1';
create function private.zz_future_fn() returns int language sql as 'select 1';
select test.ok(not has_function_privilege('anon', 'public.zz_future_fn()', 'execute')
               and not has_function_privilege('authenticated', 'public.zz_future_fn()', 'execute'),
               'nouvelle fonction public : non exécutable par défaut');
select test.ok(not has_function_privilege('anon', 'private.zz_future_fn()', 'execute')
               and not has_function_privilege('authenticated', 'private.zz_future_fn()', 'execute'),
               'nouvelle fonction private : non exécutable par défaut');
create table public.zz_future_tbl (id int);
select test.ok(not has_table_privilege('anon', 'public.zz_future_tbl', 'select')
               and not has_table_privilege('authenticated', 'public.zz_future_tbl', 'select'),
               'nouvelle table : aucun droit par défaut');

-- ---------------------------------------------------------------------
-- 2. Tables : liste exacte, droits de table et colonnes modifiables (liste exacte)
-- ---------------------------------------------------------------------
select test.ok(
  (select array_agg(c.relname::text order by c.relname::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'zz_future_tbl')
  = array['ai_usage_events','amendment_items','amendments','audit_log','catalog_items','clients','company_profiles','invoices','item_progress','labor_rates','license_keys','memberships','payments','plans','platform_admins',
          'price_request_lines','price_requests','profiles','proformas','progress_steps','project_expenses','project_images','project_phases','projects','quote_items','quote_sections','quote_template_items','quote_templates','quote_translations','quotes','site_logs','site_snags','support_messages','support_threads','tenant_glossary','tenants']::text[],
  'liste exacte des tables de public');

select test.ok(
  (select string_agg(table_name || ':' || privs, ' | ' order by table_name) from (
     select table_name, string_agg(privilege_type, ',' order by privilege_type) privs
       from information_schema.table_privileges
      where grantee = 'authenticated' and table_schema = 'public' and table_name <> 'zz_future_tbl' group by table_name) t)
  = 'amendment_items:DELETE,SELECT | amendments:DELETE,SELECT | audit_log:SELECT | catalog_items:DELETE,SELECT | clients:DELETE,SELECT | company_profiles:SELECT | invoices:DELETE,SELECT | item_progress:SELECT | labor_rates:DELETE,SELECT | memberships:SELECT | payments:DELETE,SELECT | plans:SELECT | price_request_lines:SELECT | price_requests:DELETE | profiles:SELECT'
    || ' | proformas:DELETE,SELECT | progress_steps:DELETE,SELECT | project_expenses:DELETE,SELECT | project_images:DELETE,SELECT | project_phases:DELETE,SELECT | projects:DELETE,SELECT'
    || ' | quote_items:DELETE,SELECT | quote_sections:DELETE,SELECT | quote_template_items:DELETE,SELECT | quote_templates:DELETE,SELECT | quote_translations:DELETE,SELECT | quotes:DELETE,SELECT | site_logs:DELETE,SELECT | site_snags:DELETE,SELECT | support_messages:SELECT'
    || ' | support_threads:SELECT | tenant_glossary:DELETE,SELECT | tenants:SELECT',
  'droits de table exacts pour authenticated (aucun droit sur license_keys en table, platform_admins, ai_usage_events)');

select test.ok(
  (select string_agg(k || '=' || cols, ' | ' order by k) from (
     select table_name || '.' || privilege_type k, string_agg(column_name, ',' order by column_name) cols
       from information_schema.column_privileges
      where grantee = 'authenticated' and table_schema = 'public' and privilege_type in ('INSERT', 'UPDATE')
        and table_name <> 'zz_future_tbl'
      group by table_name, privilege_type) t)
  = 'amendment_items.INSERT=amendment_id,base_item_id,id,label,position,qty,sign,tenant_id,unit,unit_price'
    || ' | amendment_items.UPDATE=base_item_id,done_on,label,note,pct,position,qty,qty_purchased,qty_used,sign,unit,unit_price'
    || ' | amendments.INSERT=created_by,id,issued_on,quote_id,reason,tenant_id,title'
    || ' | amendments.UPDATE=accepted_on,issued_on,reason,status,title'
    || ' | catalog_items.INSERT=category,id,label,label_en,tenant_id,unit,unit_price'
    || ' | catalog_items.UPDATE=category,label,label_en,unit,unit_price'
    || ' | clients.INSERT=address,email,id,name,notes,phone,tax_id,tenant_id'
    || ' | clients.UPDATE=address,deleted_at,email,name,notes,phone,tax_id'
    || ' | company_profiles.INSERT=accent,address,email,footer_text,legal_name,logo,payment_info,phone,registration_no,show_amount_words,show_breakdown,show_signature,tagline,tax_id,template,tenant_id,website'
    || ' | company_profiles.UPDATE=accent,address,email,footer_text,legal_name,logo,payment_info,phone,registration_no,show_amount_words,show_breakdown,show_signature,tagline,tax_id,template,website'
    || ' | invoices.INSERT=created_by,due_on,id,label,mode,notes,pct,position,quote_id,requested,tenant_id'
    || ' | invoices.UPDATE=due_on,label,mode,notes,pct,position,requested,status'
    || ' | item_progress.UPDATE=done_on,note,pct,phase_id,qty_purchased,qty_used'
    || ' | labor_rates.INSERT=id,rate,tenant_id,trade,unit'
    || ' | labor_rates.UPDATE=rate,trade,unit'
    || ' | payments.INSERT=amount,created_by,id,invoice_id,method,paid_on,provider,reference,tenant_id'
    || ' | payments.UPDATE=amount,method,paid_on,provider,reference'
    || ' | price_requests.UPDATE=auto_apply,markup_pct,note,supplier_name,title'
    || ' | profiles.UPDATE=display_name,locale,phone'
    || ' | proformas.INSERT=created_by,id,notes,quote_id,tenant_id,valid_until'
    || ' | proformas.UPDATE=notes,status,valid_until'
    || ' | progress_steps.INSERT=done,id,item_id,label,position,project_id,tenant_id'
    || ' | progress_steps.UPDATE=done,label,position'
    || ' | project_expenses.INSERT=amount,created_by,id,incurred_on,kind,label,project_id,qty,supplier,tenant_id,unit'
    || ' | project_expenses.UPDATE=amount,incurred_on,kind,label,qty,supplier,unit'
    || ' | project_images.INSERT=created_by,image,project_id,tenant_id'
    || ' | project_images.UPDATE=image'
    || ' | project_phases.INSERT=id,name,position,project_id,tenant_id'
    || ' | project_phases.UPDATE=name,position'
    || ' | projects.INSERT=created_by,due_on,id,name,notes,quote_id,started_on,status,tenant_id'
    || ' | projects.UPDATE=due_on,name,notes,quick_pcts,started_on,status'
    || ' | quote_items.INSERT=breakdown,client_supplied,id,kind,label,metre,pct,position,qty,quote_id,section_id,tenant_id,unit,unit_price'
    || ' | quote_items.UPDATE=breakdown,client_supplied,kind,label,metre,pct,position,qty,section_id,unit,unit_price'
    || ' | quote_sections.INSERT=id,position,quote_id,tenant_id,title'
    || ' | quote_sections.UPDATE=position,title'
    || ' | quote_template_items.INSERT=breakdown,id,kind,label,pct,position,qty,section,template_id,tenant_id,unit,unit_price'
    || ' | quote_template_items.UPDATE=breakdown,kind,label,pct,position,qty,section,unit,unit_price'
    || ' | quote_templates.INSERT=id,name,notes,tenant_id,trade'
    || ' | quote_templates.UPDATE=name,notes,trade'
    || ' | quote_translations.INSERT=content,lang,model,quote_id,reviewed,source_hash,tenant_id'
    || ' | quote_translations.UPDATE=content,model,reviewed,source_hash'
    || ' | quotes.INSERT=client_id,created_by,currency,discount_pct,id,issued_on,notes,numbering,status,tenant_id,title,tva_rate,valid_until'
    || ' | quotes.UPDATE=client_id,currency,discount_pct,issued_on,notes,numbering,status,title,tva_rate,valid_until'
    || ' | site_logs.INSERT=created_by,id,issues,log_on,project_id,summary,tenant_id,weather,workers'
    || ' | site_logs.UPDATE=issues,log_on,summary,weather,workers'
    || ' | site_snags.INSERT=created_by,detail,id,location,project_id,raised_on,tenant_id,title'
    || ' | site_snags.UPDATE=detail,location,resolved_on,status,title'
    || ' | support_messages.INSERT=author_id,author_kind,body,id,tenant_id,thread_id'
    || ' | support_threads.INSERT=created_by,id,subject,tenant_id'
    || ' | support_threads.UPDATE=status'
    || ' | tenant_glossary.INSERT=id,lang,source,target,tenant_id'
    || ' | tenant_glossary.UPDATE=source,target'
    || ' | tenants.UPDATE=country,currency,name',
  'colonnes modifiables exactes (jamais : plan, expiration, suspension, montants, numéros, rôles, clés de licence)');

select test.ok(
  (select coalesce(string_agg(table_schema || '.' || table_name || ':' || privilege_type, ',' order by table_name, privilege_type), '')
     from information_schema.table_privileges where grantee = 'anon' and table_schema in ('public', 'private') and table_name <> 'zz_future_tbl')
  = 'public.plans:SELECT',
  'anon : seul droit existant = lecture du catalogue des plans');
select test.ok((select count(*) from information_schema.column_privileges
                 where grantee = 'anon' and table_schema in ('public', 'private') and table_name <> 'plans') = 0,
               'anon : aucun droit sur une colonne hors plans');

-- Colonnes sensibles : jamais lisibles ni modifiables directement par un utilisateur
select test.ok(not has_column_privilege('authenticated', 'public.license_keys', 'key_hash', 'select'),
               'le hachage des clés de licence n''est lisible par personne côté client');
select test.ok(not has_column_privilege('authenticated', 'public.tenants', 'plan_code', 'update')
           and not has_column_privilege('authenticated', 'public.tenants', 'plan_expires_at', 'update')
           and not has_column_privilege('authenticated', 'public.tenants', 'suspended_at', 'update'),
               'plan, expiration et suspension : non modifiables côté client');
select test.ok(not has_column_privilege('authenticated', 'public.quotes', 'total', 'update')
           and not has_column_privilege('authenticated', 'public.quotes', 'number', 'update')
           and not has_column_privilege('authenticated', 'public.quotes', 'subtotal', 'update'),
               'totaux et numéro de devis : non modifiables côté client');

-- ---------------------------------------------------------------------
-- 3. Policies et schémas
-- ---------------------------------------------------------------------
select test.ok((select count(*) from pg_policies where schemaname = 'public' and roles::text ~ 'anon|public'
                   and policyname <> 'plans_read') = 0,
               'aucune policy n''ouvre de table à anon/public, sauf la lecture du catalogue des plans');

select test.ok(
  (select array_agg(c.relname::text order by c.relname::text) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'zz_future_tbl'
      and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname))
  = array['ai_usage_events', 'platform_admins']::text[],
  'seules ai_usage_events et platform_admins sont « RLS sans policy » (inaccessibles par conception)');

select test.ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon n''a pas accès au schéma private');
select test.ok(not has_schema_privilege('authenticated', 'public', 'create')
           and not has_schema_privilege('authenticated', 'private', 'create')
           and not has_schema_privilege('anon', 'public', 'create'),
               'personne ne peut créer d''objet dans public/private depuis l''API');

-- ---------------------------------------------------------------------
-- 4. Fonctions SECURITY DEFINER : search_path vide EXACTEMENT (pas seulement « défini »)
-- ---------------------------------------------------------------------
select test.ok((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname in ('public', 'private') and p.prosecdef and p.proname <> 'zz_future_fn'
                   and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))) = 0,
               'toutes les fonctions SECURITY DEFINER ont un search_path vide');

-- Aucune vue (une vue SECURITY DEFINER par défaut contournerait RLS)
select test.ok((select count(*) from pg_views where schemaname in ('public', 'private')) = 0, 'aucune vue dans public/private');

rollback;
\echo
\echo '=== SOCLE DE SÉCURITÉ FIGÉ : PASSÉ ==='
