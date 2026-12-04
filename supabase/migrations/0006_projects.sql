-- =====================================================================
--  DevisPro V2 — 0006_projects.sql  (suivi de chantier)
--   1. projects          : un chantier = un devis ACCEPTÉ (relation 1-1), créé en un clic
--   2. item_progress     : avancement (0–100 %) de chaque ligne du devis ; créé par trigger au démarrage du chantier,
--                          donc modifiable seulement (jamais créé ni supprimé) par l'utilisateur
--   3. project_expenses  : dépenses réelles (matériaux, main d'œuvre, matériel, divers)
--
--  Les calculs (avancement pondéré, valeur acquise, dépenses contre budget, marge) sont faits dans
--  packages/core/src/project.ts : aucune vue, aucune donnée dérivée stockée.
--  Le devis reste verrouillé tant qu'il est accepté : l'avancement vit dans sa propre table.
--  Règle : aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

-- Clés composites : une ligne d'avancement ne peut viser qu'une ligne du MÊME devis, donc du même chantier et du même tenant
alter table public.quote_items add constraint quote_items_id_tenant_quote_key unique (id, tenant_id, quote_id);

-- ---------------------------------------------------------------------
-- 1. Chantiers
-- ---------------------------------------------------------------------
create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  quote_id    uuid not null,
  name        text not null check (char_length(btrim(name)) between 1 and 200),
  status      text not null default 'active' check (status in ('active', 'paused', 'done')),
  started_on  date not null default current_date,
  due_on      date,
  notes       text check (char_length(notes) <= 4000),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (due_on is null or due_on >= started_on),
  unique (id, tenant_id),
  unique (id, tenant_id, quote_id),
  unique (quote_id),                                   -- un devis ne donne qu'un seul chantier
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create index projects_tenant_idx on public.projects (tenant_id, created_at desc);
create trigger trg_touch before update on public.projects
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.projects
  for each row execute function private.enforce_row_cap('projects', '2000');

-- Un chantier ne démarre que sur un devis accepté
create function private.projects_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_status public.quote_status;
begin
  -- FOR SHARE : un changement de statut concurrent attend la fin de cette insertion, puis voit le chantier
  -- (sans ce verrou, les deux transactions pouvaient réussir ensemble et laisser un chantier sur un devis déverrouillé).
  select status into v_status from public.quotes where id = new.quote_id and tenant_id = new.tenant_id for share;
  if v_status is distinct from 'accepted' then
    raise exception 'quote_not_accepted' using hint = 'Le devis doit être accepté pour démarrer un chantier.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_projects_guard before insert on public.projects
  for each row execute function private.projects_guard();

-- Tant qu'un chantier existe, son devis ne peut pas quitter l'état « accepté » (les lignes se déverrouilleraient
-- sous les pieds de l'avancement). Il faut d'abord supprimer le chantier.
create function private.quote_status_project_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.projects where quote_id = new.id) then
    raise exception 'project_exists' using hint = 'Supprimez d''abord le chantier lié à ce devis.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_status_project_guard before update of status on public.quotes
  for each row when (old.status = 'accepted' and new.status is distinct from old.status)
  execute function private.quote_status_project_guard();

-- ---------------------------------------------------------------------
-- 2. Avancement par ligne de devis
-- ---------------------------------------------------------------------
create table public.item_progress (
  item_id     uuid primary key,
  tenant_id   uuid not null,
  quote_id    uuid not null,
  project_id  uuid not null,
  pct         numeric(5,2) not null default 0 check (pct between 0 and 100),
  updated_at  timestamptz not null default now(),
  foreign key (item_id, tenant_id, quote_id) references public.quote_items (id, tenant_id, quote_id) on delete cascade,
  foreign key (project_id, tenant_id, quote_id) references public.projects (id, tenant_id, quote_id) on delete cascade
);
create index item_progress_project_idx on public.item_progress (project_id);
create index item_progress_tenant_idx on public.item_progress (tenant_id);  -- liste des chantiers : avancement lu par entreprise
create trigger trg_touch before update on public.item_progress
  for each row execute function private.touch_updated_at();

-- Au démarrage du chantier : une ligne d'avancement à 0 % pour chaque ligne du devis
create function private.projects_seed_progress()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.item_progress (item_id, tenant_id, quote_id, project_id)
  select i.id, i.tenant_id, i.quote_id, new.id
    from public.quote_items i where i.quote_id = new.quote_id and i.tenant_id = new.tenant_id;
  return new;
end $$;
create trigger trg_projects_seed after insert on public.projects
  for each row execute function private.projects_seed_progress();

-- ---------------------------------------------------------------------
-- 3. Dépenses réelles
-- ---------------------------------------------------------------------
create table public.project_expenses (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  project_id   uuid not null,
  incurred_on  date not null default current_date check (incurred_on >= date '2000-01-01'),
  kind         text not null check (kind in ('material', 'labor', 'equipment', 'other')),
  label        text not null check (char_length(btrim(label)) between 1 and 200),
  amount       numeric(14,2) not null check (amount > 0),
  qty          numeric(12,3) check (qty >= 0),                       -- ex. 3 jours de maçon (facultatif)
  unit         text check (char_length(unit) <= 20),
  supplier     text check (char_length(supplier) <= 120),
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Une dépense ne peut appartenir qu'à un chantier du MÊME tenant
  foreign key (project_id, tenant_id) references public.projects (id, tenant_id) on delete cascade
);
create index project_expenses_idx on public.project_expenses (project_id, incurred_on desc, created_at desc);
create index project_expenses_tenant_idx on public.project_expenses (tenant_id);  -- plafond de lignes (trigger) et lectures par entreprise
create trigger trg_touch before update on public.project_expenses
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.project_expenses
  for each row execute function private.enforce_row_cap('project_expenses', '50000');

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.projects         enable row level security;
alter table public.item_progress    enable row level security;
alter table public.project_expenses enable row level security;

create policy projects_select on public.projects for select to authenticated using (private.is_member(tenant_id));
create policy projects_insert on public.projects for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy projects_update on public.projects for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy projects_delete on public.projects for delete to authenticated using (private.can_write(tenant_id));

create policy progress_select on public.item_progress for select to authenticated using (private.is_member(tenant_id));
create policy progress_update on public.item_progress for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));

create policy expenses_select on public.project_expenses for select to authenticated using (private.is_member(tenant_id));
create policy expenses_insert on public.project_expenses for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy expenses_update on public.project_expenses for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy expenses_delete on public.project_expenses for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne)
-- =====================================================================
revoke all on public.projects, public.item_progress, public.project_expenses from public, anon, authenticated;

grant select, delete on public.projects to authenticated;
grant insert (id, tenant_id, quote_id, name, status, started_on, due_on, notes, created_by) on public.projects to authenticated;
grant update (name, status, started_on, due_on, notes) on public.projects to authenticated;

grant select on public.item_progress to authenticated;                 -- jamais créé ni supprimé par le client
grant update (pct) on public.item_progress to authenticated;

grant select, delete on public.project_expenses to authenticated;
grant insert (id, tenant_id, project_id, incurred_on, kind, label, amount, qty, unit, supplier, created_by) on public.project_expenses to authenticated;
grant update (incurred_on, kind, label, amount, qty, unit, supplier) on public.project_expenses to authenticated;
