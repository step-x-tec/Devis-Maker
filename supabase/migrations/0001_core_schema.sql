-- =====================================================================
--  DevisPro V2 — 0001_core_schema.sql
--  Schéma de base "secure by default".
--
--  Principes (voir docs/03_SECURITY_BASELINE.md) :
--   1. Tout est refusé par défaut : RLS activé partout + GRANT explicites.
--   2. Appartenance = table `memberships` (jamais une colonne modifiable
--      sur le profil de l'utilisateur).
--   3. Le client ne peut PAS écrire : plan, totaux, numéros, rôles, clés.
--      Ces champs ne sont modifiables que par triggers / RPC serveur.
--   4. Clés de licence stockées hachées (SHA-256), jamais en clair.
--   5. Journal d'audit immuable.
--   6. Fonctions SECURITY DEFINER : search_path vide + schéma `private`.
--
--  S'exécute sur Supabase (migrations CLI) et sur un Postgres 15+ nu
--  avec supabase/tests/00_supabase_stubs.sql (tests CI).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.tenant_role  as enum ('owner', 'admin', 'member', 'viewer');
create type public.quote_status as enum ('draft', 'sent', 'accepted', 'rejected', 'expired');
create type public.thread_status as enum ('open', 'pending', 'closed');
create type public.author_kind  as enum ('user', 'staff');

-- ---------------------------------------------------------------------
-- Plans (catalogue public, lecture seule)
-- NULL = illimité
-- ---------------------------------------------------------------------
create table public.plans (
  code              text primary key check (code ~ '^[a-z_]{2,30}$'),
  name              text not null,
  price_month_xof   integer not null default 0 check (price_month_xof >= 0),
  price_year_xof    integer not null default 0 check (price_year_xof >= 0),
  max_quotes        integer check (max_quotes   >= 0),
  max_clients       integer check (max_clients  >= 0),
  max_members       integer check (max_members  >= 1),
  ai_credits_month  integer check (ai_credits_month >= 0),
  cloud_sync        boolean not null default false,
  sort_order        smallint not null default 0
);

insert into public.plans
  (code, name, price_month_xof, price_year_xof, max_quotes, max_clients, max_members, ai_credits_month, cloud_sync, sort_order)
values
  ('free',       'Gratuit',     0,     0,     3,    5,    1,    0,    false, 0),
  ('starter',    'Starter',     1500,  15000, 25,   30,   1,    5,    true,  1),
  ('pro',        'Pro',         3500,  35000, null, null, 3,    50,   true,  2),
  ('enterprise', 'Entreprise',  8000,  80000, null, null, null, null, true,  3);

-- ---------------------------------------------------------------------
-- Tenants (entreprises clientes)
-- ---------------------------------------------------------------------
create table public.tenants (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(name) between 2 and 120),
  country          char(2)  not null default 'TG' check (country ~ '^[A-Z]{2}$'),
  currency         char(3)  not null default 'XOF' check (currency ~ '^[A-Z]{3}$'),
  plan_code        text not null default 'free' references public.plans(code),
  plan_expires_at  timestamptz,
  suspended_at     timestamptz,
  quote_seq        integer not null default 0,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Memberships (qui appartient à quel tenant, avec quel rôle)
-- ---------------------------------------------------------------------
create table public.memberships (
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  user_id     uuid not null references auth.users(id)     on delete cascade,
  role        public.tenant_role not null default 'member',
  created_at  timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

-- ---------------------------------------------------------------------
-- Profils (infos personnelles seulement — AUCUN droit ici)
-- ---------------------------------------------------------------------
create table public.profiles (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  display_name  text check (char_length(display_name) <= 120),
  phone         text check (char_length(phone) <= 40),
  locale        text not null default 'fr' check (locale in ('fr', 'en')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Admins plateforme (gérés uniquement via migration / service_role)
-- ---------------------------------------------------------------------
create table public.platform_admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------
create table public.clients (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 160),
  email       text check (char_length(email) <= 254),
  phone       text check (char_length(phone) <= 40),
  address     text check (char_length(address) <= 400),
  tax_id      text check (char_length(tax_id) <= 60),
  notes       text check (char_length(notes) <= 4000),
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
create index clients_tenant_idx on public.clients (tenant_id) where deleted_at is null;

-- ---------------------------------------------------------------------
-- Devis
-- Les montants sont calculés par trigger : le client ne les écrit jamais.
-- ---------------------------------------------------------------------
create table public.quotes (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  client_id        uuid,
  number           text not null,
  title            text not null check (char_length(title) between 1 and 200),
  status           public.quote_status not null default 'draft',
  currency         char(3) not null default 'XOF' check (currency ~ '^[A-Z]{3}$'),
  tva_rate         numeric(5,2) not null default 18 check (tva_rate between 0 and 100),
  discount_pct     numeric(5,2) not null default 0  check (discount_pct between 0 and 100),
  issued_on        date not null default current_date,
  valid_until      date,
  notes            text check (char_length(notes) <= 4000),
  subtotal         numeric(14,2) not null default 0,
  discount_amount  numeric(14,2) not null default 0,
  tax_amount       numeric(14,2) not null default 0,
  total            numeric(14,2) not null default 0,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, tenant_id),
  unique (tenant_id, number),
  -- Un devis ne peut référencer qu'un client du MÊME tenant
  foreign key (client_id, tenant_id) references public.clients (id, tenant_id)
);
create index quotes_tenant_idx on public.quotes (tenant_id, created_at desc);

create table public.quote_items (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  quote_id    uuid not null,
  position    integer not null default 0,
  label       text not null check (char_length(label) between 1 and 300),
  unit        text not null default 'u' check (char_length(unit) <= 20),
  qty         numeric(12,3) not null default 1 check (qty >= 0),
  unit_price  numeric(14,2) not null default 0 check (unit_price >= 0),
  created_at  timestamptz not null default now(),
  -- Une ligne ne peut appartenir qu'à un devis du MÊME tenant
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create index quote_items_quote_idx on public.quote_items (quote_id);

-- ---------------------------------------------------------------------
-- Licences (clés hachées)
-- ---------------------------------------------------------------------
create table public.license_keys (
  id                  uuid primary key default gen_random_uuid(),
  key_hash            text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  key_hint            text not null,                       -- 4 derniers caractères
  plan_code           text not null references public.plans(code),
  duration_days       integer not null check (duration_days between 1 and 3660),
  created_by          uuid references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  redeemed_by_tenant  uuid references public.tenants(id) on delete set null,
  redeemed_at         timestamptz,
  revoked_at          timestamptz
);

-- ---------------------------------------------------------------------
-- Journal d'audit (append-only)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id          bigint generated always as identity primary key,
  tenant_id   uuid,            -- volontairement SANS clé étrangère : l'audit survit à la suppression du tenant
  actor_id    uuid,
  action      text not null,
  entity      text,
  entity_id   text,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_tenant_idx on public.audit_log (tenant_id, created_at desc);
create index audit_actor_idx  on public.audit_log (actor_id, action, created_at desc);

-- ---------------------------------------------------------------------
-- Support (chat utilisateur <-> équipe)
-- ---------------------------------------------------------------------
create table public.support_threads (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  created_by       uuid not null references auth.users(id) on delete cascade,
  subject          text not null check (char_length(subject) between 1 and 200),
  status           public.thread_status not null default 'open',
  last_message_at  timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  unique (id, tenant_id)
);
create index support_threads_tenant_idx on public.support_threads (tenant_id, last_message_at desc);

create table public.support_messages (
  id           uuid primary key default gen_random_uuid(),
  thread_id    uuid not null,
  tenant_id    uuid not null,
  author_id    uuid not null references auth.users(id) on delete cascade,
  author_kind  public.author_kind not null default 'user',
  body         text not null check (char_length(body) between 1 and 4000),
  created_at   timestamptz not null default now(),
  foreign key (thread_id, tenant_id) references public.support_threads (id, tenant_id) on delete cascade
);
create index support_messages_thread_idx on public.support_messages (thread_id, created_at);

-- =====================================================================
--  Fonctions utilitaires (schéma private, search_path vide)
-- =====================================================================
create function private.is_member(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = p_tenant and m.user_id = (select auth.uid())
  );
$$;

create function private.has_role(p_tenant uuid, p_roles public.tenant_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = p_tenant
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

-- Écriture autorisée : rôle owner/admin/member ET tenant non suspendu
create function private.can_write(p_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role(p_tenant, array['owner','admin','member']::public.tenant_role[])
     and exists (select 1 from public.tenants t where t.id = p_tenant and t.suspended_at is null);
$$;

-- Admin plateforme = présent dans platform_admins ET session MFA (aal2)
create function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_admins p where p.user_id = (select auth.uid()))
     and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

create function private.effective_plan(p_tenant uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when t.plan_expires_at is not null and t.plan_expires_at < now()
              then 'free' else t.plan_code end
  from public.tenants t where t.id = p_tenant;
$$;

-- Écriture d'audit (appelée par triggers et RPC ; jamais exposée au client)
create function private.write_audit(
  p_tenant uuid, p_action text, p_entity text, p_entity_id text, p_meta jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (tenant_id, actor_id, action, entity, entity_id, meta)
  values (p_tenant, (select auth.uid()), p_action, p_entity, p_entity_id, coalesce(p_meta, '{}'::jsonb));
$$;

-- =====================================================================
--  Triggers
-- =====================================================================
create function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger trg_touch before update on public.tenants  for each row execute function private.touch_updated_at();
create trigger trg_touch before update on public.profiles for each row execute function private.touch_updated_at();
create trigger trg_touch before update on public.clients  for each row execute function private.touch_updated_at();
create trigger trg_touch before update on public.quotes   for each row execute function private.touch_updated_at();

-- Profil minimal à l'inscription : volontairement trivial pour ne jamais
-- bloquer la création d'un compte (leçon du prototype).
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Limites de plan appliquées côté serveur
create function private.enforce_plan_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_res   text := tg_argv[0];
  v_plan  text := private.effective_plan(new.tenant_id);
  v_limit integer;
  v_count bigint;
begin
  if v_res = 'clients' then
    select max_clients into v_limit from public.plans where code = v_plan;
    select count(*) into v_count from public.clients where tenant_id = new.tenant_id and deleted_at is null;
  elsif v_res = 'quotes' then
    select max_quotes into v_limit from public.plans where code = v_plan;
    select count(*) into v_count from public.quotes where tenant_id = new.tenant_id;
  elsif v_res = 'members' then
    select max_members into v_limit from public.plans where code = v_plan;
    select count(*) into v_count from public.memberships where tenant_id = new.tenant_id;
  else
    raise exception 'unknown_limit_resource: %', v_res;
  end if;

  if v_limit is not null and v_count >= v_limit then
    raise exception 'plan_limit_reached: %', v_res
      using hint = 'Passez à un plan supérieur.', errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger trg_limit before insert on public.clients
  for each row execute function private.enforce_plan_limit('clients');
create trigger trg_limit before insert on public.quotes
  for each row execute function private.enforce_plan_limit('quotes');
create trigger trg_limit before insert on public.memberships
  for each row execute function private.enforce_plan_limit('members');

-- Numérotation séquentielle par tenant (le client ne peut pas la choisir)
create function private.assign_quote_number()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_seq integer;
begin
  update public.tenants set quote_seq = quote_seq + 1
   where id = new.tenant_id returning quote_seq into v_seq;
  new.number := 'DEV-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  return new;
end $$;

create trigger trg_number before insert on public.quotes
  for each row execute function private.assign_quote_number();

-- Calcul des totaux : unique chemin d'écriture des montants
create function private.compute_quote_totals()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Un devis accepté est figé : ni taux, ni remise, ni devise, ni client ne peuvent changer
  if tg_op = 'UPDATE' and old.status = 'accepted'
     and (new.tva_rate, new.discount_pct, new.currency, new.client_id)
         is distinct from (old.tva_rate, old.discount_pct, old.currency, old.client_id) then
    raise exception 'quote_locked' using hint = 'Un devis accepté ne peut plus être modifié.';
  end if;
  select coalesce(sum(round(i.qty * i.unit_price, 2)), 0)
    into new.subtotal
    from public.quote_items i where i.quote_id = new.id;
  new.discount_amount := round(new.subtotal * new.discount_pct / 100, 2);
  new.tax_amount      := round((new.subtotal - new.discount_amount) * new.tva_rate / 100, 2);
  new.total           := new.subtotal - new.discount_amount + new.tax_amount;
  return new;
end $$;

create trigger trg_totals before insert or update on public.quotes
  for each row execute function private.compute_quote_totals();

-- Une ligne modifiée force le recalcul du devis parent ; un devis accepté est verrouillé
create function private.quote_items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_quote uuid := coalesce(new.quote_id, old.quote_id);
        v_status public.quote_status;
begin
  select status into v_status from public.quotes where id = v_quote;
  -- pg_trigger_depth() = 1 : ignore les suppressions en cascade (suppression de devis/tenant)
  if v_status = 'accepted' and tg_when = 'BEFORE' and pg_trigger_depth() = 1 then
    raise exception 'quote_locked' using hint = 'Un devis accepté ne peut plus être modifié.';
  end if;
  if tg_when = 'AFTER' and pg_trigger_depth() = 1 then
    update public.quotes set updated_at = now() where id = v_quote;  -- relance compute_quote_totals
  end if;
  return coalesce(new, old);
end $$;

create trigger trg_items_lock before insert or update or delete on public.quote_items
  for each row execute function private.quote_items_guard();
create trigger trg_items_recalc after insert or update or delete on public.quote_items
  for each row execute function private.quote_items_guard();

-- Audit générique (identifiants seulement, pas de données personnelles)
create function private.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row    jsonb := to_jsonb(coalesce(new, old));
  v_tenant uuid  := case tg_table_name when 'tenants' then (v_row ->> 'id')::uuid
                                       else (v_row ->> 'tenant_id')::uuid end;
  v_meta   jsonb := '{}'::jsonb;
begin
  if tg_table_name = 'quotes' and tg_op = 'UPDATE' then
    v_meta := jsonb_build_object('from', old.status, 'to', new.status);
  end if;
  perform private.write_audit(
    v_tenant, tg_table_name || '.' || lower(tg_op), tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id'), v_meta);
  return coalesce(new, old);
end $$;

create trigger trg_audit after insert or delete on public.quotes
  for each row execute function private.audit_row();
create trigger trg_audit_status after update on public.quotes
  for each row when (old.status is distinct from new.status) execute function private.audit_row();
create trigger trg_audit after insert or delete on public.clients
  for each row execute function private.audit_row();
create trigger trg_audit after insert or update or delete on public.memberships
  for each row execute function private.audit_row();
create trigger trg_audit after update on public.tenants
  for each row when (old.suspended_at is distinct from new.suspended_at) execute function private.audit_row();

-- Audit immuable (même pour service_role : les triggers s'appliquent toujours)
create function private.audit_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log_is_append_only' using errcode = '42501';
end $$;

create trigger trg_audit_no_change before update or delete on public.audit_log
  for each row execute function private.audit_immutable();
create trigger trg_audit_no_truncate before truncate on public.audit_log
  for each statement execute function private.audit_immutable();

-- Support : met à jour last_message_at à chaque message
create function private.support_touch_thread()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.support_threads set last_message_at = now() where id = new.thread_id;
  return new;
end $$;

create trigger trg_support_touch after insert on public.support_messages
  for each row execute function private.support_touch_thread();

-- =====================================================================
--  RPC (seuls points d'entrée pour les actions sensibles)
-- =====================================================================
create function public.create_tenant(
  p_name text, p_country text default 'TG', p_currency text default 'XOF'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if char_length(v_name) not between 2 and 120 then raise exception 'invalid_name'; end if;
  if (select count(*) from public.memberships where user_id = v_uid and role = 'owner') >= 5 then
    raise exception 'tenant_limit_reached';
  end if;

  insert into public.tenants (name, country, currency, created_by)
  values (v_name, upper(p_country), upper(p_currency), v_uid)
  returning id into v_id;

  insert into public.memberships (tenant_id, user_id, role) values (v_id, v_uid, 'owner');
  perform private.write_audit(v_id, 'tenant.created', 'tenants', v_id::text);
  return v_id;
end $$;

-- Génération de clés (admin plateforme + MFA). Le clair n'est retourné qu'ici, une seule fois.
create function public.admin_generate_license_keys(
  p_plan text, p_duration_days integer, p_qty integer default 1
) returns table (license_key text, hint text)
language plpgsql security definer set search_path = '' as $$
declare v_hex text; v_norm text; v_display text; i integer;
begin
  if not private.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_qty not between 1 and 200 then raise exception 'invalid_qty'; end if;
  if not exists (select 1 from public.plans where code = p_plan and code <> 'free') then
    raise exception 'invalid_plan';
  end if;

  for i in 1 .. p_qty loop
    v_hex     := upper(encode(extensions.gen_random_bytes(10), 'hex'));   -- 80 bits
    v_norm    := 'DPRO' || v_hex;
    v_display := 'DPRO-' || substr(v_hex,1,4) || '-' || substr(v_hex,5,4) || '-' ||
                 substr(v_hex,9,4) || '-' || substr(v_hex,13,4) || '-' || substr(v_hex,17,4);
    insert into public.license_keys (key_hash, key_hint, plan_code, duration_days, created_by)
    values (encode(extensions.digest(v_norm, 'sha256'), 'hex'), right(v_hex, 4), p_plan, p_duration_days, auth.uid());
    license_key := v_display;
    hint := right(v_hex, 4);
    return next;
  end loop;
  perform private.write_audit(null, 'license.generated', 'license_keys', null,
    jsonb_build_object('plan', p_plan, 'days', p_duration_days, 'qty', p_qty));
end $$;

create function public.admin_revoke_license_key(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.license_keys set revoked_at = now()
   where id = p_id and redeemed_at is null and revoked_at is null;
  perform private.write_audit(null, 'license.revoked', 'license_keys', p_id::text);
end $$;

-- Activation d'une clé par le propriétaire du tenant.
-- Un échec ne lève PAS d'exception (pour que l'audit de l'échec soit conservé) ;
-- 5 échecs / 15 min => blocage temporaire.
create function public.redeem_license(p_tenant uuid, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_hash text; v_lic public.license_keys; v_fails integer; v_exp timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not private.has_role(p_tenant, array['owner']::public.tenant_role[]) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*) into v_fails from public.audit_log
   where actor_id = v_uid and action = 'license.redeem_failed' and created_at > now() - interval '15 minutes';
  if v_fails >= 5 then raise exception 'too_many_attempts' using errcode = 'P0001'; end if;

  v_hash := encode(extensions.digest(upper(regexp_replace(coalesce(p_key,''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex');

  select * into v_lic from public.license_keys
   where key_hash = v_hash and redeemed_at is null and revoked_at is null
   for update;

  if not found then
    perform private.write_audit(p_tenant, 'license.redeem_failed', 'license_keys', null);
    return jsonb_build_object('ok', false, 'error', 'invalid_key');
  end if;

  update public.license_keys set redeemed_by_tenant = p_tenant, redeemed_at = now() where id = v_lic.id;

  update public.tenants t
     set plan_code = v_lic.plan_code,
         plan_expires_at = (case when t.plan_code = v_lic.plan_code and t.plan_expires_at > now()
                                 then t.plan_expires_at else now() end)
                           + make_interval(days => v_lic.duration_days)
   where t.id = p_tenant
   returning t.plan_expires_at into v_exp;

  perform private.write_audit(p_tenant, 'license.redeemed', 'license_keys', v_lic.id::text,
    jsonb_build_object('plan', v_lic.plan_code, 'hint', v_lic.key_hint));
  return jsonb_build_object('ok', true, 'plan', v_lic.plan_code, 'expires_at', v_exp);
end $$;

-- =====================================================================
--  Row Level Security
-- =====================================================================
alter table public.plans            enable row level security;
alter table public.tenants          enable row level security;
alter table public.memberships      enable row level security;
alter table public.profiles         enable row level security;
alter table public.platform_admins  enable row level security;   -- aucune policy => inaccessible
alter table public.clients          enable row level security;
alter table public.quotes           enable row level security;
alter table public.quote_items      enable row level security;
alter table public.license_keys     enable row level security;
alter table public.audit_log        enable row level security;
alter table public.support_threads  enable row level security;
alter table public.support_messages enable row level security;

-- plans : catalogue public
create policy plans_read on public.plans for select to anon, authenticated using (true);

-- tenants
create policy tenants_select on public.tenants for select to authenticated
  using (private.is_member(id) or private.is_platform_admin());
create policy tenants_update on public.tenants for update to authenticated
  using (private.has_role(id, array['owner','admin']::public.tenant_role[]))
  with check (private.has_role(id, array['owner','admin']::public.tenant_role[]));

-- memberships (écriture uniquement par RPC)
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid())
         or private.has_role(tenant_id, array['owner','admin']::public.tenant_role[])
         or private.is_platform_admin());

-- profiles : chacun le sien
create policy profiles_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- clients
create policy clients_select on public.clients for select to authenticated
  using (private.is_member(tenant_id));
create policy clients_insert on public.clients for insert to authenticated
  with check (private.can_write(tenant_id));
create policy clients_update on public.clients for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy clients_delete on public.clients for delete to authenticated
  using (private.has_role(tenant_id, array['owner','admin']::public.tenant_role[]));

-- quotes
create policy quotes_select on public.quotes for select to authenticated
  using (private.is_member(tenant_id));
create policy quotes_insert on public.quotes for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy quotes_update on public.quotes for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy quotes_delete on public.quotes for delete to authenticated
  using (private.can_write(tenant_id) and status = 'draft');

-- quote_items
create policy items_select on public.quote_items for select to authenticated
  using (private.is_member(tenant_id));
create policy items_insert on public.quote_items for insert to authenticated
  with check (private.can_write(tenant_id));
create policy items_update on public.quote_items for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy items_delete on public.quote_items for delete to authenticated
  using (private.can_write(tenant_id));

-- license_keys : lecture admin plateforme uniquement (sans key_hash, cf. GRANT)
create policy license_keys_admin_select on public.license_keys for select to authenticated
  using (private.is_platform_admin());

-- audit_log : lecture seule
create policy audit_select on public.audit_log for select to authenticated
  using ((tenant_id is not null and private.has_role(tenant_id, array['owner','admin']::public.tenant_role[]))
         or private.is_platform_admin());

-- support
create policy threads_select on public.support_threads for select to authenticated
  using (created_by = (select auth.uid())
         or private.has_role(tenant_id, array['owner','admin']::public.tenant_role[])
         or private.is_platform_admin());
create policy threads_insert on public.support_threads for insert to authenticated
  with check (created_by = (select auth.uid()) and private.is_member(tenant_id));
create policy threads_update on public.support_threads for update to authenticated
  using (created_by = (select auth.uid()) or private.is_platform_admin())
  with check (created_by = (select auth.uid()) or private.is_platform_admin());

create policy messages_select on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_threads t where t.id = thread_id));
create policy messages_insert on public.support_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (
      (author_kind = 'user'  and exists (select 1 from public.support_threads t where t.id = thread_id))
      or (author_kind = 'staff' and private.is_platform_admin())
    )
  );

-- =====================================================================
--  GRANT : on retire tout puis on accorde au plus juste (colonne par colonne)
-- =====================================================================
revoke all on all tables    in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

-- Futurs objets : rien par défaut (chaque migration doit accorder explicitement)
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant usage on schema public to anon, authenticated;

-- Helpers évalués par les policies RLS (exécutés avec les droits de l'appelant)
grant execute on function
  private.is_member(uuid),
  private.has_role(uuid, public.tenant_role[]),
  private.can_write(uuid),
  private.is_platform_admin()
to authenticated;

grant select on public.plans to anon, authenticated;

grant select on public.tenants to authenticated;
grant update (name, country, currency) on public.tenants to authenticated;

grant select on public.memberships to authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, phone, locale) on public.profiles to authenticated;

grant select, delete on public.clients to authenticated;
-- `id` insérable : permet des identifiants générés côté client (interface optimiste, hors ligne)
grant insert (id, tenant_id, name, email, phone, address, tax_id, notes) on public.clients to authenticated;
grant update (name, email, phone, address, tax_id, notes, deleted_at) on public.clients to authenticated;

grant select, delete on public.quotes to authenticated;
grant insert (id, tenant_id, client_id, title, status, currency, tva_rate, discount_pct, issued_on, valid_until, notes, created_by)
  on public.quotes to authenticated;
grant update (client_id, title, status, currency, tva_rate, discount_pct, issued_on, valid_until, notes)
  on public.quotes to authenticated;

grant select, delete on public.quote_items to authenticated;
grant insert (id, tenant_id, quote_id, position, label, unit, qty, unit_price) on public.quote_items to authenticated;
grant update (position, label, unit, qty, unit_price) on public.quote_items to authenticated;

-- license_keys : jamais key_hash
grant select (id, key_hint, plan_code, duration_days, created_at, redeemed_by_tenant, redeemed_at, revoked_at)
  on public.license_keys to authenticated;

grant select on public.audit_log to authenticated;

grant select on public.support_threads to authenticated;
grant insert (id, tenant_id, created_by, subject) on public.support_threads to authenticated;
grant update (status) on public.support_threads to authenticated;
grant select on public.support_messages to authenticated;
grant insert (id, thread_id, tenant_id, author_id, author_kind, body) on public.support_messages to authenticated;

-- RPC exposées
grant execute on function public.create_tenant(text, text, text)                    to authenticated;
grant execute on function public.redeem_license(uuid, text)                         to authenticated;
grant execute on function public.admin_generate_license_keys(text, integer, integer) to authenticated;
grant execute on function public.admin_revoke_license_key(uuid)                     to authenticated;

-- =====================================================================
--  Realtime (support) — idempotent, ignoré hors Supabase
-- =====================================================================
do $$ begin
  begin alter publication supabase_realtime add table public.support_messages;
  exception when duplicate_object or undefined_object then null; end;
  begin alter publication supabase_realtime add table public.support_threads;
  exception when duplicate_object or undefined_object then null; end;
end $$;
