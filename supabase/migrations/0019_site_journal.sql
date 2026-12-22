-- =====================================================================
--  DevisPro V2 — 0019_site_journal.sql
--  Journal de chantier et réserves.
--   1. site_logs  : une entrée de journal (date, météo, effectif, travaux du jour, difficultés) — plusieurs par jour permises.
--   2. site_snags : une réserve (défaut à reprendre) : ouverte → levée, avec sa date de levée.
--  Aucune de ces tables ne touche aux montants. Même modèle de sécurité que `project_expenses` :
--   - lecture : tout membre de l'entreprise ; écriture : `can_write` (propriétaire, admin, membre ; entreprise non suspendue) ;
--   - rattachées à un chantier du MÊME tenant (clé étrangère composite) ; `tenant_id` et `project_id` jamais modifiables ;
--   - plafond de lignes par entreprise ; suppressions directes tracées dans `audit_log` (identifiants seulement).
--  Règle : droits accordés colonne par colonne.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Journal
-- ---------------------------------------------------------------------
create table public.site_logs (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  project_id  uuid not null,
  log_on      date not null default current_date check (log_on >= date '2000-01-01'),
  weather     text check (weather in ('sun', 'cloud', 'rain', 'storm')),
  workers     integer check (workers between 0 and 5000),
  summary     text not null check (char_length(btrim(summary)) between 1 and 2000),
  issues      text check (char_length(issues) <= 1000),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (project_id, tenant_id) references public.projects (id, tenant_id) on delete cascade
);
create index site_logs_idx on public.site_logs (project_id, log_on desc, created_at desc);
create index site_logs_tenant_idx on public.site_logs (tenant_id);
create trigger trg_touch before update on public.site_logs
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.site_logs
  for each row execute function private.enforce_row_cap('site_logs', '50000');
create trigger trg_audit after delete on public.site_logs
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();

-- ---------------------------------------------------------------------
-- 2. Réserves
-- ---------------------------------------------------------------------
create table public.site_snags (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  project_id  uuid not null,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  detail      text check (char_length(detail) <= 1000),
  location    text check (char_length(location) <= 120),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  raised_on   date not null default current_date check (raised_on >= date '2000-01-01'),
  resolved_on date check (resolved_on >= date '2000-01-01'),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Ouverte = pas de date de levée ; levée = date de levée obligatoire
  constraint site_snags_resolved_check check ((status = 'open' and resolved_on is null) or (status = 'resolved' and resolved_on is not null)),
  foreign key (project_id, tenant_id) references public.projects (id, tenant_id) on delete cascade
);
create index site_snags_idx on public.site_snags (project_id, status, raised_on desc, created_at desc);
create index site_snags_tenant_idx on public.site_snags (tenant_id);
create trigger trg_touch before update on public.site_snags
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.site_snags
  for each row execute function private.enforce_row_cap('site_snags', '50000');
create trigger trg_audit after delete on public.site_snags
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.site_logs  enable row level security;
alter table public.site_snags enable row level security;

create policy site_logs_select on public.site_logs for select to authenticated using (private.is_member(tenant_id));
create policy site_logs_insert on public.site_logs for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy site_logs_update on public.site_logs for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy site_logs_delete on public.site_logs for delete to authenticated using (private.can_write(tenant_id));

create policy site_snags_select on public.site_snags for select to authenticated using (private.is_member(tenant_id));
create policy site_snags_insert on public.site_snags for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy site_snags_update on public.site_snags for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy site_snags_delete on public.site_snags for delete to authenticated using (private.can_write(tenant_id));

-- ---------------------------------------------------------------------
-- GRANT (colonne par colonne)
-- ---------------------------------------------------------------------
revoke all on public.site_logs, public.site_snags from public, anon, authenticated;

grant select, delete on public.site_logs to authenticated;
grant insert (id, tenant_id, project_id, log_on, weather, workers, summary, issues, created_by) on public.site_logs to authenticated;
grant update (log_on, weather, workers, summary, issues) on public.site_logs to authenticated;

grant select, delete on public.site_snags to authenticated;
grant insert (id, tenant_id, project_id, title, detail, location, raised_on, created_by) on public.site_snags to authenticated;
grant update (title, detail, location, status, resolved_on) on public.site_snags to authenticated;
