-- =====================================================================
--  DevisPro V2 — 0005_templates_labor.sql
--   1. Taux de main d'œuvre par entreprise (labor_rates) : métier + heure/jour + taux
--   2. Modèles de devis de l'entreprise (quote_templates + quote_template_items)
--   3. Sous-détail de prix d'une ligne (quote_items.breakdown, JSON borné) :
--      matériaux + main d'œuvre + matériel → déboursé, frais généraux, marge → prix unitaire.
--      Le prix unitaire reste la SEULE valeur lue par le calcul des totaux (inchangé) ;
--      le sous-détail ne sert qu'à l'expliquer et à le recalculer dans l'éditeur.
--   4. duplicate_quote reprend le sous-détail ; save_quote_as_template enregistre un devis comme modèle
--
--  Les modèles « métier » livrés avec l'application (gros œuvre, électricité…) sont dans le code
--  (packages/core), pas en base : aucune donnée globale à protéger, mise à jour par déploiement.
--  Règle : aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Taux de main d'œuvre
-- ---------------------------------------------------------------------
create table public.labor_rates (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  trade       text not null check (char_length(btrim(trade)) between 1 and 80),   -- « Maçon », « Électricien »…
  unit        text not null default 'j' check (unit in ('h', 'j')),               -- heure ou journée
  rate        numeric(14,2) not null default 0 check (rate >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
create unique index labor_rates_dedupe on public.labor_rates (tenant_id, lower(btrim(trade)), unit);
create trigger trg_touch before update on public.labor_rates
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.labor_rates
  for each row execute function private.enforce_row_cap('labor_rates', '200');

-- ---------------------------------------------------------------------
-- 2. Modèles de devis de l'entreprise
-- ---------------------------------------------------------------------
create table public.quote_templates (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  trade       text check (char_length(trade) <= 40),            -- métier / catégorie libre
  notes       text check (char_length(notes) <= 4000),          -- conditions reprises dans le devis
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (id, tenant_id)
);
create unique index quote_templates_dedupe on public.quote_templates (tenant_id, lower(btrim(name)));
create trigger trg_touch before update on public.quote_templates
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.quote_templates
  for each row execute function private.enforce_row_cap('quote_templates', '100');

-- Sous-détail : { "v":1, "fg_pct":10, "margin_pct":15, "components":[{ "kind":"material|labor|equipment|other",
--                 "label":"…", "unit":"…", "qty":0.5, "cost":8000 }] } — borné ici, validé finement par l'application
create table public.quote_template_items (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  template_id  uuid not null,
  position     integer not null default 0,
  label        text not null check (char_length(label) between 1 and 300),
  unit         text not null default 'u' check (char_length(unit) <= 20),
  qty          numeric(12,3) not null default 1 check (qty >= 0),
  unit_price   numeric(14,2) not null default 0 check (unit_price >= 0),
  breakdown    jsonb check (breakdown is null or (
                 jsonb_typeof(breakdown) = 'object' and pg_column_size(breakdown) <= 16384
                 and jsonb_typeof(breakdown -> 'components') = 'array' and jsonb_array_length(breakdown -> 'components') <= 40)),
  created_at   timestamptz not null default now(),
  -- Une ligne de modèle ne peut appartenir qu'à un modèle du MÊME tenant
  foreign key (template_id, tenant_id) references public.quote_templates (id, tenant_id) on delete cascade
);
create index quote_template_items_idx on public.quote_template_items (template_id, position);
create trigger trg_cap before insert on public.quote_template_items
  for each row execute function private.enforce_row_cap('quote_template_items', '5000');

-- ---------------------------------------------------------------------
-- 3. Sous-détail d'une ligne de devis
-- ---------------------------------------------------------------------
alter table public.quote_items
  add column breakdown jsonb check (breakdown is null or (
    jsonb_typeof(breakdown) = 'object' and pg_column_size(breakdown) <= 16384
    and jsonb_typeof(breakdown -> 'components') = 'array' and jsonb_array_length(breakdown -> 'components') <= 40));

-- ---------------------------------------------------------------------
-- 4. RPC (SECURITY INVOKER : RLS, droits colonne par colonne, plafonds et verrous s'appliquent)
-- ---------------------------------------------------------------------
-- Duplication : reprend désormais le sous-détail (mêmes arguments, mêmes droits d'exécution)
create or replace function public.duplicate_quote(p_source uuid, p_new_id uuid default gen_random_uuid(), p_title text default null)
returns uuid language plpgsql set search_path = '' as $$
declare s public.quotes%rowtype;
begin
  select * into s from public.quotes where id = p_source;   -- RLS : invisible si autre entreprise
  if not found then raise exception 'quote_not_found'; end if;

  insert into public.quotes (id, tenant_id, client_id, title, status, currency, tva_rate, discount_pct,
                             issued_on, valid_until, notes, created_by)
  values (p_new_id, s.tenant_id, s.client_id, left(coalesce(nullif(btrim(p_title), ''), s.title), 200),
          'draft', s.currency, s.tva_rate, s.discount_pct, current_date, null, s.notes, (select auth.uid()));

  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown
    from public.quote_items i where i.quote_id = p_source
   order by i.position, i.created_at;

  return p_new_id;
end $$;

-- Enregistre un devis (lignes + sous-détails + conditions) comme modèle réutilisable
create function public.save_quote_as_template(p_quote uuid, p_name text, p_trade text default null, p_template uuid default gen_random_uuid())
returns uuid language plpgsql set search_path = '' as $$
declare s public.quotes%rowtype;
begin
  select * into s from public.quotes where id = p_quote;   -- RLS : invisible si autre entreprise
  if not found then raise exception 'quote_not_found'; end if;
  if char_length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'invalid_name'; end if;

  insert into public.quote_templates (id, tenant_id, name, trade, notes)
  values (p_template, s.tenant_id, left(btrim(p_name), 120), nullif(left(btrim(coalesce(p_trade, '')), 40), ''), s.notes);

  insert into public.quote_template_items (tenant_id, template_id, position, label, unit, qty, unit_price, breakdown)
  select i.tenant_id, p_template, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown
    from public.quote_items i where i.quote_id = p_quote
   order by i.position, i.created_at;

  return p_template;
end $$;

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.labor_rates          enable row level security;
alter table public.quote_templates      enable row level security;
alter table public.quote_template_items enable row level security;

create policy labor_select on public.labor_rates for select to authenticated using (private.is_member(tenant_id));
create policy labor_insert on public.labor_rates for insert to authenticated with check (private.can_write(tenant_id));
create policy labor_update on public.labor_rates for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy labor_delete on public.labor_rates for delete to authenticated using (private.can_write(tenant_id));

create policy templates_select on public.quote_templates for select to authenticated using (private.is_member(tenant_id));
create policy templates_insert on public.quote_templates for insert to authenticated with check (private.can_write(tenant_id));
create policy templates_update on public.quote_templates for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy templates_delete on public.quote_templates for delete to authenticated using (private.can_write(tenant_id));

create policy template_items_select on public.quote_template_items for select to authenticated using (private.is_member(tenant_id));
create policy template_items_insert on public.quote_template_items for insert to authenticated with check (private.can_write(tenant_id));
create policy template_items_update on public.quote_template_items for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy template_items_delete on public.quote_template_items for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne)
-- =====================================================================
revoke all on public.labor_rates, public.quote_templates, public.quote_template_items from public, anon, authenticated;

grant select, delete on public.labor_rates to authenticated;
grant insert (id, tenant_id, trade, unit, rate) on public.labor_rates to authenticated;
grant update (trade, unit, rate) on public.labor_rates to authenticated;

grant select, delete on public.quote_templates to authenticated;
grant insert (id, tenant_id, name, trade, notes) on public.quote_templates to authenticated;
grant update (name, trade, notes) on public.quote_templates to authenticated;

grant select, delete on public.quote_template_items to authenticated;
grant insert (id, tenant_id, template_id, position, label, unit, qty, unit_price, breakdown) on public.quote_template_items to authenticated;
grant update (position, label, unit, qty, unit_price, breakdown) on public.quote_template_items to authenticated;

grant insert (breakdown) on public.quote_items to authenticated;
grant update (breakdown) on public.quote_items to authenticated;

revoke all on function public.save_quote_as_template(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.save_quote_as_template(uuid, text, text, uuid) to authenticated;
