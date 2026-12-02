-- =====================================================================
--  DevisPro V2 — 0002_admin_helpers.sql
--  RPC du back-office. Principes :
--   * toutes exigent private.is_platform_admin() (présent dans platform_admins + MFA aal2)
--   * elles ne renvoient que des AGRÉGATS et des métadonnées d'entreprise :
--     jamais le contenu des devis ou des clients (minimisation des données)
--   * chaque action qui modifie quelque chose écrit dans l'audit immuable
-- =====================================================================

-- Permet à l'interface de savoir si l'utilisateur courant est admin (sans fuite : faux pour tout le monde sinon)
create function public.am_i_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin();
$$;

create function public.admin_dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'tenants_total',        (select count(*) from public.tenants),
    'tenants_suspended',    (select count(*) from public.tenants where suspended_at is not null),
    'users_total',          (select count(*) from auth.users),
    'quotes_total',         (select count(*) from public.quotes),
    'open_threads',         (select count(*) from public.support_threads where status <> 'closed'),
    'licenses_available',   (select count(*) from public.license_keys where redeemed_at is null and revoked_at is null),
    'licenses_redeemed',    (select count(*) from public.license_keys where redeemed_at is not null),
    'tenants_by_plan',      coalesce((select jsonb_object_agg(plan_code, n)
                                        from (select plan_code, count(*) n from public.tenants group by plan_code) x), '{}'::jsonb)
  );
end $$;

create function public.admin_list_tenants(p_limit integer default 100, p_offset integer default 0)
returns table (
  id uuid, name text, country char(2), plan_code text, plan_expires_at timestamptz,
  suspended_at timestamptz, created_at timestamptz, owner_email text,
  members bigint, clients_count bigint, quotes_count bigint
) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select t.id, t.name, t.country, t.plan_code, t.plan_expires_at, t.suspended_at, t.created_at,
           (select u.email::text from public.memberships m join auth.users u on u.id = m.user_id
             where m.tenant_id = t.id and m.role = 'owner' order by m.created_at limit 1),
           (select count(*) from public.memberships m where m.tenant_id = t.id),
           (select count(*) from public.clients c where c.tenant_id = t.id and c.deleted_at is null),
           (select count(*) from public.quotes q where q.tenant_id = t.id)
      from public.tenants t
     order by t.created_at desc
     limit greatest(1, least(coalesce(p_limit, 100), 200)) offset greatest(0, coalesce(p_offset, 0));
end $$;

create function public.admin_set_tenant_suspended(p_tenant uuid, p_suspended boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.tenants set suspended_at = case when p_suspended then now() else null end where id = p_tenant;
  if not found then raise exception 'tenant_not_found'; end if;
  perform private.write_audit(p_tenant, case when p_suspended then 'admin.tenant_suspended' else 'admin.tenant_reinstated' end,
                              'tenants', p_tenant::text, jsonb_build_object('reason', left(coalesce(p_reason, ''), 500)));
end $$;

-- Geste commercial / correction manuelle d'un plan (toujours tracé, avec motif obligatoire)
create function public.admin_grant_plan(p_tenant uuid, p_plan text, p_days integer, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days not between 1 and 3660 then raise exception 'invalid_days'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  if not exists (select 1 from public.plans where code = p_plan) then raise exception 'invalid_plan'; end if;
  update public.tenants set plan_code = p_plan, plan_expires_at = now() + make_interval(days => p_days) where id = p_tenant;
  if not found then raise exception 'tenant_not_found'; end if;
  perform private.write_audit(p_tenant, 'admin.plan_granted', 'tenants', p_tenant::text,
                              jsonb_build_object('plan', p_plan, 'days', p_days, 'reason', left(p_reason, 500)));
end $$;

-- Droits : seulement les utilisateurs connectés ; le contrôle réel est fait dans la fonction.
revoke all on function public.am_i_platform_admin(), public.admin_dashboard_stats(),
  public.admin_list_tenants(integer, integer), public.admin_set_tenant_suspended(uuid, boolean, text),
  public.admin_grant_plan(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.am_i_platform_admin(), public.admin_dashboard_stats(),
  public.admin_list_tenants(integer, integer), public.admin_set_tenant_suspended(uuid, boolean, text),
  public.admin_grant_plan(uuid, text, integer, text) to authenticated;
