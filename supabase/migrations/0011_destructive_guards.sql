-- =====================================================================
--  0011 — Actions irréversibles : droits resserrés + traces d'audit
--
--  • Supprimer un encaissement ou un chantier : propriétaire et administrateur seulement
--    (et entreprise non suspendue). Le contrôle est dans la base, pas seulement dans l'écran.
--  • Toute suppression de chantier, de dépense, d'article du catalogue, de taux de main-d'œuvre,
--    de modèle de devis ou de terme du glossaire est tracée dans audit_log (identifiants seulement).
--  • Une suppression en cascade (chantier → dépenses) n'écrit qu'UNE trace : celle du chantier.
-- =====================================================================

-- 1. Droits : propriétaire / admin
drop policy payments_delete on public.payments;
create policy payments_delete on public.payments for delete to authenticated
  using (private.can_write(tenant_id)
         and private.has_role(tenant_id, array['owner', 'admin']::public.tenant_role[]));

drop policy projects_delete on public.projects;
create policy projects_delete on public.projects for delete to authenticated
  using (private.can_write(tenant_id)
         and private.has_role(tenant_id, array['owner', 'admin']::public.tenant_role[]));

-- 2. Audit des suppressions (trigger générique : tenant_id et id lus sur la ligne)
create trigger trg_audit after delete on public.projects
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();

-- Seulement les suppressions directes (profondeur 0 dans WHEN, évaluée avant l'entrée dans le trigger) : ni cascade d'un chantier, ni suppression d'entreprise
create trigger trg_audit after delete on public.project_expenses
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();

create trigger trg_audit after delete on public.catalog_items
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();
create trigger trg_audit after delete on public.labor_rates
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();
create trigger trg_audit after delete on public.quote_templates
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();
create trigger trg_audit after delete on public.tenant_glossary
  for each row when (pg_trigger_depth() = 0) execute function private.audit_row();
