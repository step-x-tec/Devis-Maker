-- =====================================================================
--  0007 — Chantiers : index manquants et verrou du garde de démarrage
--  (corrections issues de la relecture de la migration 0006, déjà déployée : elle n'est pas modifiée.)
-- =====================================================================

-- Le trigger de plafond de lignes compte par tenant_id à chaque INSERT, et la liste des chantiers lit l'avancement
-- par entreprise : sans index, c'était un balayage complet de la table, toutes entreprises confondues.
create index if not exists project_expenses_tenant_idx on public.project_expenses (tenant_id);
create index if not exists item_progress_tenant_idx on public.item_progress (tenant_id);

-- FOR SHARE : un changement de statut concurrent du devis attend la fin de l'insertion du chantier, puis le voit
-- (sans ce verrou, les deux transactions pouvaient réussir ensemble et laisser un chantier sur un devis déverrouillé).
-- CREATE OR REPLACE conserve les droits existants (aucune exécution accordée : socle de sécurité inchangé).
create or replace function private.projects_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_status public.quote_status;
begin
  select status into v_status from public.quotes where id = new.quote_id and tenant_id = new.tenant_id for share;
  if v_status is distinct from 'accepted' then
    raise exception 'quote_not_accepted' using hint = 'Le devis doit être accepté pour démarrer un chantier.', errcode = 'P0001';
  end if;
  return new;
end $$;
