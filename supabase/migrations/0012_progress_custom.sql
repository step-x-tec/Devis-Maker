-- =====================================================================
--  0012 — Suivi de chantier personnalisable
--   1. item_progress : note, date de réalisation, quantités achetée / utilisée, phase
--   2. project_phases : phases nommées d'un chantier (Fondations, Élévation…) ; une ligne appartient à 0 ou 1 phase
--   3. progress_steps : étapes propres à une ligne (coffrage, ferraillage, coulage) ;
--                       dès qu'une ligne a des étapes, son % est DÉDUIT des étapes cochées (par la base)
--   4. projects.quick_pcts : boutons de raccourci d'avancement choisis pour le chantier (défaut : 0/25/50/75/100)
--
--  Règle : aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Avancement : champs libres
-- ---------------------------------------------------------------------
alter table public.item_progress
  add column note           text check (char_length(note) <= 500),
  add column done_on        date check (done_on >= date '2000-01-01'),
  add column qty_purchased  numeric(12,3) not null default 0 check (qty_purchased >= 0),
  add column qty_used       numeric(12,3) not null default 0 check (qty_used >= 0),
  add column phase_id       uuid;
alter table public.item_progress
  add constraint item_progress_item_tenant_project_key unique (item_id, tenant_id, project_id);

-- ---------------------------------------------------------------------
-- 2. Phases
-- ---------------------------------------------------------------------
create table public.project_phases (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  project_id  uuid not null,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (id, tenant_id, project_id),
  foreign key (project_id, tenant_id) references public.projects (id, tenant_id) on delete cascade
);
create unique index project_phases_name_idx on public.project_phases (project_id, lower(btrim(name)));
create trigger trg_cap before insert on public.project_phases
  for each row execute function private.enforce_row_cap('project_phases', '5000');

-- Supprimer une phase ne supprime pas ses lignes : elles redeviennent « sans phase »
alter table public.item_progress
  add constraint item_progress_phase_fkey foreign key (phase_id, tenant_id, project_id)
  references public.project_phases (id, tenant_id, project_id) on delete set null (phase_id);

-- ---------------------------------------------------------------------
-- 3. Étapes d'une ligne
-- ---------------------------------------------------------------------
create table public.progress_steps (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  project_id  uuid not null,
  item_id     uuid not null,
  label       text not null check (char_length(btrim(label)) between 1 and 120),
  position    integer not null default 0,
  done        boolean not null default false,
  created_at  timestamptz not null default now(),
  foreign key (item_id, tenant_id, project_id) references public.item_progress (item_id, tenant_id, project_id) on delete cascade
);
create index progress_steps_item_idx on public.progress_steps (item_id, position);
create index progress_steps_project_idx on public.progress_steps (project_id);
create trigger trg_cap before insert on public.progress_steps
  for each row execute function private.enforce_row_cap('progress_steps', '20000');

-- 30 étapes au plus par ligne
create function private.progress_steps_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.progress_steps where item_id = new.item_id) >= 30 then
    raise exception 'too_many_steps' using hint = '30 étapes au plus par ligne.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_steps_limit before insert on public.progress_steps
  for each row execute function private.progress_steps_limit();

-- Le % d'une ligne = part des étapes cochées (arrondi à 2 décimales, « moitié vers le haut » comme PostgreSQL).
-- Sans aucune étape (ou après les avoir toutes supprimées), le % saisi à la main est conservé.
create function private.progress_steps_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_item uuid := coalesce(new.item_id, old.item_id); v_total int; v_done int;
begin
  select count(*), count(*) filter (where done) into v_total, v_done from public.progress_steps where item_id = v_item;
  if v_total > 0 then
    update public.item_progress set pct = round(100.0 * v_done / v_total, 2)
     where item_id = v_item and pct is distinct from round(100.0 * v_done / v_total, 2);
  end if;
  return null;
end $$;
create trigger trg_steps_sync after insert or update of done or delete on public.progress_steps
  for each row execute function private.progress_steps_sync();

-- Garde-fous de l'avancement :
--  • si la ligne a des étapes, son % ne se règle pas à la main (profondeur 1 = écriture directe ; 2 = via le trigger des étapes)
--  • la date de réalisation se pose toute seule quand on atteint 100 % et s'efface si on repasse en dessous
create function private.item_progress_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.pct is distinct from old.pct then
    if pg_trigger_depth() = 1 and exists (select 1 from public.progress_steps where item_id = new.item_id) then
      raise exception 'pct_from_steps' using hint = 'Cette ligne a des étapes : cochez-les, le pourcentage en découle.', errcode = 'P0001';
    end if;
    if new.pct >= 100 and old.pct < 100 and new.done_on is null then new.done_on := current_date; end if;
    if new.pct < 100 and old.pct >= 100 then new.done_on := null; end if;
  end if;
  return new;
end $$;
create trigger trg_progress_guard before update on public.item_progress
  for each row execute function private.item_progress_guard();

-- ---------------------------------------------------------------------
-- 4. Raccourcis d'avancement du chantier
-- ---------------------------------------------------------------------
alter table public.projects add column quick_pcts numeric(5,2)[];

create function private.projects_quick_pcts_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.quick_pcts is not null and (
       cardinality(new.quick_pcts) not between 1 and 8
       or exists (select 1 from unnest(new.quick_pcts) x where x is null or x < 0 or x > 100)) then
    raise exception 'invalid_quick_pcts' using hint = 'Entre 1 et 8 raccourcis, chacun entre 0 et 100.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_quick_pcts_guard before insert or update of quick_pcts on public.projects
  for each row execute function private.projects_quick_pcts_guard();

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.project_phases enable row level security;
alter table public.progress_steps enable row level security;

create policy phases_select on public.project_phases for select to authenticated using (private.is_member(tenant_id));
create policy phases_insert on public.project_phases for insert to authenticated with check (private.can_write(tenant_id));
create policy phases_update on public.project_phases for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy phases_delete on public.project_phases for delete to authenticated using (private.can_write(tenant_id));

create policy steps_select on public.progress_steps for select to authenticated using (private.is_member(tenant_id));
create policy steps_insert on public.progress_steps for insert to authenticated with check (private.can_write(tenant_id));
create policy steps_update on public.progress_steps for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy steps_delete on public.progress_steps for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne)
-- =====================================================================
revoke all on public.project_phases, public.progress_steps from public, anon, authenticated;

grant select, delete on public.project_phases to authenticated;
grant insert (id, tenant_id, project_id, name, position) on public.project_phases to authenticated;
grant update (name, position) on public.project_phases to authenticated;

grant select, delete on public.progress_steps to authenticated;
grant insert (id, tenant_id, project_id, item_id, label, position, done) on public.progress_steps to authenticated;
grant update (label, position, done) on public.progress_steps to authenticated;

grant update (note, done_on, qty_purchased, qty_used, phase_id) on public.item_progress to authenticated;
grant update (quick_pcts) on public.projects to authenticated;
