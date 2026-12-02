-- Tests des RPC du back-office (0002_admin_helpers.sql)
\set ON_ERROR_STOP on
\set alice '00000000-0000-0000-0000-00000000000a'
\set root  '00000000-0000-0000-0000-00000000000d'

begin;
\ir helpers.sql

insert into auth.users (id, email) values (:'alice', 'alice@test'), (:'root', 'root@test');
insert into public.platform_admins (user_id) values (:'root');

select test.login(:'alice');
select public.create_tenant('Alice BTP') as ta \gset
insert into public.clients (tenant_id, name) values (:'ta', 'Client confidentiel');
insert into public.quotes (tenant_id, title, created_by) values (:'ta', 'Devis confidentiel', :'alice');
reset role;

-- Non-admin
select test.login(:'alice');
select test.ok(public.am_i_platform_admin() = false,                         'am_i_platform_admin : faux pour un utilisateur normal');
select test.throws($$select public.admin_dashboard_stats()$$,                'non-admin : stats refusées',   'forbidden');
select test.throws($$select * from public.admin_list_tenants()$$,            'non-admin : liste refusée',    'forbidden');
select test.throws(format($$select public.admin_set_tenant_suspended(%L, true)$$, :'ta'), 'non-admin : suspension refusée', 'forbidden');
select test.throws(format($$select public.admin_grant_plan(%L, 'pro', 30, 'x')$$, :'ta'), 'non-admin : octroi de plan refusé', 'forbidden');
reset role;

select test.anon();
select test.throws($$select public.am_i_platform_admin()$$, 'anon : RPC admin non exécutable', 'permission denied');
reset role;

-- Admin sans MFA
select test.login(:'root', 'aal1');
select test.ok(public.am_i_platform_admin() = false,           'admin sans MFA : am_i_platform_admin = faux');
select test.throws($$select public.admin_dashboard_stats()$$,  'admin sans MFA : stats refusées', 'forbidden');
reset role;

-- Admin avec MFA
select test.login(:'root', 'aal2');
select test.ok(public.am_i_platform_admin(),                                                 'admin MFA : reconnu');
select test.ok((public.admin_dashboard_stats() ->> 'tenants_total')::int = 1
           and (public.admin_dashboard_stats() ->> 'quotes_total')::int = 1,                 'admin MFA : statistiques correctes');
select test.ok((select count(*) from public.admin_list_tenants()) = 1
           and (select owner_email from public.admin_list_tenants()) = 'alice@test'
           and (select quotes_count from public.admin_list_tenants()) = 1,                   'admin MFA : liste des entreprises avec agrégats');
select test.ok((select count(*) from public.quotes) = 0 and (select count(*) from public.clients) = 0,
               'admin MFA : ne peut PAS lire les devis ni les clients des entreprises');

select test.throws(format($$select public.admin_grant_plan(%L, 'pro', 30, '')$$, :'ta'), 'octroi de plan sans motif refusé', 'reason_required');
select public.admin_grant_plan(:'ta', 'pro', 30, 'Geste commercial');
select public.admin_set_tenant_suspended(:'ta', true, 'Impayé');
reset role;

select test.ok((select plan_code = 'pro' and suspended_at is not null from public.tenants where id = :'ta'),
               'plan accordé et entreprise suspendue');
select test.ok((select count(*) from public.audit_log where action in ('admin.plan_granted', 'admin.tenant_suspended')) = 2,
               'actions admin tracées dans l''audit');
select test.ok((select actor_id from public.audit_log where action = 'admin.plan_granted') = :'root'::uuid,
               'l''audit contient l''identité de l''admin');

select test.login(:'root', 'aal2');
select public.admin_set_tenant_suspended(:'ta', false);
reset role;
select test.ok((select suspended_at is null from public.tenants where id = :'ta'), 'entreprise réactivée');

rollback;
\echo
\echo '=== TESTS ADMIN PASSÉS ==='
