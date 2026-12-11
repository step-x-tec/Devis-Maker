-- =====================================================================
--  DevisPro V2 — 0013_quote_sections.sql  (lots / chapitres d'un devis)
--   - quote_sections : un devis peut regrouper ses lignes en LOTS (« Terrassements », « Fondations »…), chacun avec un
--     sous-total. Un lot n'a aucun montant propre : ses lignes gardent leur section_id, les totaux du devis ne changent pas.
--   - quote_items.section_id : lot de la ligne (NULL = sans lot). Supprimer un lot ne supprime pas ses lignes.
--   - quotes.numbering : style de numérotation imprimé (aucune, 1-2-3, lot.ligne, I/I.1, centaines 200/201).
--   - Un devis accepté est figé : ses lots aussi (comme ses lignes).
--   - duplicate_quote recopie les lots ; save_quote_as_template recopie le lot de chaque ligne (modèles à lots).
-- =====================================================================

alter table public.quotes
  add column numbering text not null default 'flat' check (numbering in ('none', 'flat', 'lot', 'roman', 'hundreds'));

create table public.quote_sections (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  quote_id   uuid not null,
  title      text not null check (char_length(btrim(title)) between 1 and 160),
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, tenant_id, quote_id),
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create index quote_sections_quote_idx on public.quote_sections (quote_id, position, created_at);
create trigger trg_cap before insert on public.quote_sections
  for each row execute function private.enforce_row_cap('quote_sections', '50000');

alter table public.quote_items add column section_id uuid;
alter table public.quote_items
  add constraint quote_items_section_fkey foreign key (section_id, tenant_id, quote_id)
  references public.quote_sections (id, tenant_id, quote_id) on delete set null (section_id);
create index quote_items_section_idx on public.quote_items (section_id) where section_id is not null;

-- Devis accepté = lots figés (mêmes règles que les lignes : les suppressions en cascade restent possibles)
create function private.quote_sections_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_quote uuid := coalesce(new.quote_id, old.quote_id);
        v_tenant uuid := coalesce(new.tenant_id, old.tenant_id);
        v_status public.quote_status;
begin
  -- Les triggers BEFORE passent avant la policy : sans ce contrôle, une autre entreprise sonderait l'état d'un devis
  if (select auth.uid()) is not null and not private.can_write(v_tenant) then
    raise exception 'new row violates row-level security policy for table "quote_sections"' using errcode = '42501';
  end if;
  select status into v_status from public.quotes where id = v_quote and tenant_id = v_tenant;
  if v_status = 'accepted' and pg_trigger_depth() = 1 then
    raise exception 'quote_locked' using hint = 'Un devis accepté ne peut plus être modifié.', errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (new.tenant_id, new.quote_id) is distinct from (old.tenant_id, old.quote_id) then
    raise exception 'section_moved' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_sections_lock before insert or update or delete on public.quote_sections
  for each row execute function private.quote_sections_guard();

alter table public.quote_sections enable row level security;
create policy sections_select on public.quote_sections for select to authenticated using (private.is_member(tenant_id));
create policy sections_insert on public.quote_sections for insert to authenticated with check (private.can_write(tenant_id));
create policy sections_update on public.quote_sections for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy sections_delete on public.quote_sections for delete to authenticated using (private.can_write(tenant_id));

revoke all on public.quote_sections from public, anon, authenticated;
grant select, delete on public.quote_sections to authenticated;
grant insert (id, tenant_id, quote_id, title, position) on public.quote_sections to authenticated;
grant update (title, position) on public.quote_sections to authenticated;
grant insert (section_id) on public.quote_items to authenticated;
grant update (section_id) on public.quote_items to authenticated;
grant insert (numbering) on public.quotes to authenticated;
grant update (numbering) on public.quotes to authenticated;

-- ---------------------------------------------------------------------
-- Modèles : le titre du lot est conservé sur chaque ligne du modèle
-- ---------------------------------------------------------------------
alter table public.quote_template_items add column section text check (char_length(section) <= 160);
grant insert (section) on public.quote_template_items to authenticated;
grant update (section) on public.quote_template_items to authenticated;

-- ---------------------------------------------------------------------
-- Duplication : recopie des lots (nouveaux identifiants) et du lot de chaque ligne
-- ---------------------------------------------------------------------
create or replace function public.duplicate_quote(p_source uuid, p_new_id uuid default gen_random_uuid(), p_title text default null)
returns uuid language plpgsql set search_path = '' as $$
declare s public.quotes%rowtype;
begin
  select * into s from public.quotes where id = p_source;   -- RLS : invisible si autre entreprise
  if not found then raise exception 'quote_not_found'; end if;

  insert into public.quotes (id, tenant_id, client_id, title, status, currency, tva_rate, discount_pct,
                             issued_on, valid_until, notes, numbering, created_by)
  values (p_new_id, s.tenant_id, s.client_id, left(coalesce(nullif(btrim(p_title), ''), s.title), 200),
          'draft', s.currency, s.tva_rate, s.discount_pct, current_date, null, s.notes, s.numbering, (select auth.uid()));

  -- Une seule instruction : les lots et les lignes qui s'y rattachent (contraintes vérifiées en fin d'instruction)
  with map as (
    select id as old_id, gen_random_uuid() as new_id from public.quote_sections where quote_id = p_source
  ), new_sections as (
    insert into public.quote_sections (id, tenant_id, quote_id, title, position)
    select m.new_id, o.tenant_id, p_new_id, o.title, o.position
      from public.quote_sections o join map m on m.old_id = o.id
    returning id
  )
  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown, kind, pct, section_id)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct,
         (select m.new_id from map m where m.old_id = i.section_id)
    from public.quote_items i where i.quote_id = p_source
   order by i.position, i.created_at;

  return p_new_id;
end $$;

create or replace function public.save_quote_as_template(p_quote uuid, p_name text, p_trade text default null, p_template uuid default gen_random_uuid())
returns uuid language plpgsql set search_path = '' as $$
declare s public.quotes%rowtype;
begin
  select * into s from public.quotes where id = p_quote;   -- RLS : invisible si autre entreprise
  if not found then raise exception 'quote_not_found'; end if;
  if char_length(btrim(coalesce(p_name, ''))) = 0 then raise exception 'invalid_name'; end if;

  insert into public.quote_templates (id, tenant_id, name, trade, notes)
  values (p_template, s.tenant_id, left(btrim(p_name), 120), nullif(left(btrim(coalesce(p_trade, '')), 40), ''), s.notes);

  insert into public.quote_template_items (tenant_id, template_id, position, label, unit, qty, unit_price, breakdown, kind, pct, section)
  select i.tenant_id, p_template, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct,
         (select left(sec.title, 160) from public.quote_sections sec where sec.id = i.section_id)
    from public.quote_items i where i.quote_id = p_quote
   order by i.position, i.created_at;

  return p_template;
end $$;
