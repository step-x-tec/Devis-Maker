-- =====================================================================
--  DevisPro V2 — 0020_project_image.sql
--  Photo unique du chantier : UNE image par chantier (clé primaire = project_id).
--   - Pas de Supabase Storage : l'image est réduite dans le navigateur (canvas, métadonnées effacées)
--     puis stockée en data-URL PNG/JPEG/WebP validée, comme le logo de l'entreprise (0008). Jamais de SVG.
--   - Table séparée de `projects` : les listes de chantiers ne chargent jamais l'image.
--   - Aucun montant. Même modèle de sécurité que le journal (0019) :
--     lecture : tout membre ; écriture : `can_write` ; `created_by = auth.uid()` ; clé étrangère composite
--     vers `projects` (même tenant) ; `tenant_id` et `project_id` jamais modifiables ;
--     suppression directe tracée dans `audit_log` (identifiants seulement), cascade silencieuse.
--  Règle : droits accordés colonne par colonne.
-- =====================================================================

create table public.project_images (
  project_id  uuid primary key,
  tenant_id   uuid not null,
  image       text not null
              check (char_length(image) <= 300000 and image ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'),
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (project_id, tenant_id) references public.projects (id, tenant_id) on delete cascade
);
create index project_images_tenant_idx on public.project_images (tenant_id);
create trigger trg_touch before update on public.project_images
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.project_images
  for each row execute function private.enforce_row_cap('project_images', '2000');
-- Pas de colonne `id` (la clé est `project_id`) : `audit_row` ne convient pas, d'où cette fonction dédiée.
create function private.project_images_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.write_audit(old.tenant_id, 'project_images.delete', 'project_images', old.project_id::text, '{}'::jsonb);
  return old;
end $$;
revoke all on function private.project_images_audit() from public, anon, authenticated;
create trigger trg_audit after delete on public.project_images
  for each row when (pg_trigger_depth() = 0) execute function private.project_images_audit();

alter table public.project_images enable row level security;

create policy project_images_select on public.project_images for select to authenticated using (private.is_member(tenant_id));
create policy project_images_insert on public.project_images for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy project_images_update on public.project_images for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy project_images_delete on public.project_images for delete to authenticated using (private.can_write(tenant_id));

revoke all on public.project_images from public, anon, authenticated;
grant select, delete on public.project_images to authenticated;
grant insert (project_id, tenant_id, image, created_by) on public.project_images to authenticated;
grant update (image) on public.project_images to authenticated;
