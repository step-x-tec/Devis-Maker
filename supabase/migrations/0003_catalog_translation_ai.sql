-- =====================================================================
--  DevisPro V2 — 0003_catalog_translation_ai.sql
--   1. Bibliothèque d'articles (catalog_items) : « enregistrer une ligne libre »
--   2. Glossaire d'entreprise (tenant_glossary) : termes imposés pour la traduction
--   3. Traductions de devis (quote_translations) : séparées du devis, donc possibles
--      même sur un devis accepté (verrouillé)
--   4. Crédits IA (ai_usage_events + RPC) : quota mensuel persisté en base, plafond journalier
--   5. Duplication d'un devis (duplicate_quote), exécutée avec les droits de l'appelant
--
--  Règle : aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Plafond de lignes par entreprise (borne le stockage en cas d'abus)
-- ---------------------------------------------------------------------
create function private.enforce_row_cap()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count bigint; v_cap integer := tg_argv[1]::integer;
begin
  execute format('select count(*) from public.%I where tenant_id = $1', tg_argv[0]) into v_count using new.tenant_id;
  if v_count >= v_cap then
    raise exception 'row_cap_reached: %', tg_argv[0]
      using hint = 'Limite atteinte pour cette entreprise.', errcode = 'P0001';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. Bibliothèque d'articles
-- ---------------------------------------------------------------------
create table public.catalog_items (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  label       text not null check (char_length(btrim(label)) between 1 and 300),
  unit        text not null default 'u' check (char_length(btrim(unit)) between 1 and 20),
  unit_price  numeric(14,2) not null default 0 check (unit_price >= 0),
  category    text check (char_length(category) <= 80),
  label_en    text check (char_length(label_en) <= 300),   -- traduction anglaise validée, réutilisée telle quelle
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
-- Un même article (désignation + unité, casse ignorée) n'existe qu'une fois par entreprise
create unique index catalog_items_dedupe on public.catalog_items (tenant_id, lower(btrim(label)), lower(btrim(unit)));
create index catalog_items_tenant_idx on public.catalog_items (tenant_id, lower(label));

create trigger trg_touch before update on public.catalog_items
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.catalog_items
  for each row execute function private.enforce_row_cap('catalog_items', '5000');

-- ---------------------------------------------------------------------
-- 2. Glossaire d'entreprise (prioritaire sur le glossaire intégré)
-- ---------------------------------------------------------------------
create table public.tenant_glossary (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  lang        text not null default 'en' check (lang in ('en')),
  source      text not null check (char_length(btrim(source)) between 1 and 120),
  target      text not null check (char_length(btrim(target)) between 1 and 160),
  created_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
create unique index tenant_glossary_dedupe on public.tenant_glossary (tenant_id, lang, lower(btrim(source)));
create trigger trg_cap before insert on public.tenant_glossary
  for each row execute function private.enforce_row_cap('tenant_glossary', '500');

-- ---------------------------------------------------------------------
-- 3. Traductions de devis
--    content = { "title": "...", "notes": "..."|null, "items": [{ "id": "<uuid>", "label": "...", "unit": "...", "flag": "..."? }] }
--    source_hash = SHA-256 du texte source au moment de la traduction (détecte une traduction périmée)
-- ---------------------------------------------------------------------
create table public.quote_translations (
  quote_id     uuid not null,
  tenant_id    uuid not null,
  lang         text not null check (lang in ('en')),
  content      jsonb not null check (jsonb_typeof(content) = 'object' and pg_column_size(content) <= 262144),
  source_hash  text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  reviewed     boolean not null default false,
  model        text check (char_length(model) <= 80),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (quote_id, lang),
  -- Une traduction ne peut appartenir qu'à un devis du MÊME tenant
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create trigger trg_touch before update on public.quote_translations
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- 4. Crédits IA — table inaccessible au client (RLS sans policy, aucun GRANT)
-- ---------------------------------------------------------------------
create table public.ai_usage_events (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  kind         text not null check (kind in ('translate_quote')),
  created_at   timestamptz not null default now(),
  refunded_at  timestamptz
);
create index ai_usage_tenant_idx on public.ai_usage_events (tenant_id, created_at desc);

-- Réserve un crédit AVANT l'appel au fournisseur d'IA. Renvoie un jeton (id de l'événement)
-- qui permet de rembourser ce crédit précis si l'appel échoue.
create function public.ai_consume(p_tenant uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c_daily_cap constant integer := 200;      -- plafond de sécurité, même pour un plan illimité
  v_limit  integer;
  v_month  bigint;
  v_day    bigint;
  v_id     uuid;
begin
  if (select auth.uid()) is null or not private.can_write(p_tenant) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind not in ('translate_quote') then raise exception 'invalid_kind'; end if;

  -- Sérialise les demandes d'une même entreprise : pas de dépassement par requêtes simultanées
  perform pg_advisory_xact_lock(hashtextextended(p_tenant::text, 0));

  select pl.ai_credits_month into v_limit
    from public.plans pl where pl.code = private.effective_plan(p_tenant);

  select count(*), count(*) filter (where created_at >= date_trunc('day', now()))
    into v_month, v_day
    from public.ai_usage_events
   where tenant_id = p_tenant and refunded_at is null and created_at >= date_trunc('month', now());

  if v_limit is not null and v_month >= v_limit then
    raise exception 'ai_quota_exceeded' using hint = 'Crédits IA du mois épuisés.', errcode = 'P0001';
  end if;
  if v_day >= c_daily_cap then
    raise exception 'ai_daily_cap' using hint = 'Plafond journalier atteint.', errcode = 'P0001';
  end if;

  insert into public.ai_usage_events (tenant_id, user_id, kind)
  values (p_tenant, (select auth.uid()), p_kind) returning id into v_id;
  perform private.write_audit(p_tenant, 'ai.' || p_kind, 'ai_usage_events', v_id::text);
  return v_id;
end $$;

-- Rembourse UN crédit, une seule fois, par celui qui l'a consommé, dans les 15 minutes.
-- (Sans le jeton renvoyé par ai_consume, personne ne peut s'offrir des crédits.)
create function public.ai_refund(p_event uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_usage_events
     set refunded_at = now()
   where id = p_event
     and user_id = (select auth.uid())
     and refunded_at is null
     and created_at > now() - interval '15 minutes';
  return found;
end $$;

-- Pour l'affichage « crédits restants » (jamais de décision de sécurité côté interface)
create function public.ai_credits(p_tenant uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_limit integer; v_used bigint;
begin
  if not private.is_member(p_tenant) then raise exception 'forbidden' using errcode = '42501'; end if;
  select pl.ai_credits_month into v_limit from public.plans pl where pl.code = private.effective_plan(p_tenant);
  select count(*) into v_used from public.ai_usage_events
   where tenant_id = p_tenant and refunded_at is null and created_at >= date_trunc('month', now());
  return jsonb_build_object('limit', v_limit, 'used', v_used,
                            'remaining', case when v_limit is null then null else greatest(v_limit - v_used, 0) end);
end $$;

-- ---------------------------------------------------------------------
-- 5. Duplication d'un devis
--    SECURITY INVOKER : tout passe par RLS, les GRANT colonne par colonne, la limite de plan
--    et la numérotation automatique, exactement comme une création à la main.
--    Le double est TOUJOURS un brouillon, daté d'aujourd'hui, sans date de validité.
-- ---------------------------------------------------------------------
create function public.duplicate_quote(p_source uuid, p_new_id uuid default gen_random_uuid(), p_title text default null)
returns uuid language plpgsql set search_path = '' as $$
declare s public.quotes%rowtype;
begin
  select * into s from public.quotes where id = p_source;   -- RLS : invisible si autre entreprise
  if not found then raise exception 'quote_not_found'; end if;

  insert into public.quotes (id, tenant_id, client_id, title, status, currency, tva_rate, discount_pct,
                             issued_on, valid_until, notes, created_by)
  values (p_new_id, s.tenant_id, s.client_id, left(coalesce(nullif(btrim(p_title), ''), s.title), 200),
          'draft', s.currency, s.tva_rate, s.discount_pct, current_date, null, s.notes, (select auth.uid()));

  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price
    from public.quote_items i where i.quote_id = p_source
   order by i.position, i.created_at;

  return p_new_id;
end $$;

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.catalog_items      enable row level security;
alter table public.tenant_glossary    enable row level security;
alter table public.quote_translations enable row level security;
alter table public.ai_usage_events    enable row level security;   -- aucune policy => inaccessible

create policy catalog_select on public.catalog_items for select to authenticated using (private.is_member(tenant_id));
create policy catalog_insert on public.catalog_items for insert to authenticated with check (private.can_write(tenant_id));
create policy catalog_update on public.catalog_items for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy catalog_delete on public.catalog_items for delete to authenticated using (private.can_write(tenant_id));

create policy glossary_select on public.tenant_glossary for select to authenticated using (private.is_member(tenant_id));
create policy glossary_insert on public.tenant_glossary for insert to authenticated with check (private.can_write(tenant_id));
create policy glossary_update on public.tenant_glossary for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy glossary_delete on public.tenant_glossary for delete to authenticated using (private.can_write(tenant_id));

create policy translations_select on public.quote_translations for select to authenticated using (private.is_member(tenant_id));
create policy translations_insert on public.quote_translations for insert to authenticated with check (private.can_write(tenant_id));
create policy translations_update on public.quote_translations for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy translations_delete on public.quote_translations for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne)
-- =====================================================================
revoke all on public.catalog_items, public.tenant_glossary, public.quote_translations, public.ai_usage_events
  from public, anon, authenticated;

grant select, delete on public.catalog_items to authenticated;
grant insert (id, tenant_id, label, unit, unit_price, category, label_en) on public.catalog_items to authenticated;
grant update (label, unit, unit_price, category, label_en) on public.catalog_items to authenticated;

grant select, delete on public.tenant_glossary to authenticated;
grant insert (id, tenant_id, lang, source, target) on public.tenant_glossary to authenticated;
grant update (source, target) on public.tenant_glossary to authenticated;

grant select, delete on public.quote_translations to authenticated;
grant insert (quote_id, tenant_id, lang, content, source_hash, reviewed, model) on public.quote_translations to authenticated;
grant update (content, source_hash, reviewed, model) on public.quote_translations to authenticated;

revoke all on function public.ai_consume(uuid, text), public.ai_refund(uuid), public.ai_credits(uuid),
  public.duplicate_quote(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_consume(uuid, text), public.ai_refund(uuid), public.ai_credits(uuid),
  public.duplicate_quote(uuid, uuid, text) to authenticated;
