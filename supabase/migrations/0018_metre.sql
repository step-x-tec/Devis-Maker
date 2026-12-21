-- =====================================================================
--  DevisPro V2 — 0018_metre.sql
--  Métré : le détail qui justifie la QUANTITÉ d'une ligne de devis (surfaces, volumes, linéaires), sur le modèle du
--  sous-détail de prix (`breakdown`). Ligne = Nombre × Longueur × Largeur × Hauteur, signe « + » ou « − » (déduction).
--  - La quantité est ÉCRITE dans `quote_items.qty` : c'est la seule valeur lue par les totaux. Le métré n'ajoute aucune
--    autorité : il explique la quantité et permet de la recalculer (`packages/core/src/metre.ts`).
--  - JSON borné (16 Ko, 60 lignes) : jamais de contenu libre illimité.
--  - Modifiable seulement tant que le devis n'est pas accepté (trigger de verrouillage existant `trg_items_lock`).
--  - duplicate_quote recopie le métré ; les modèles ne le gardent pas (ils sont réutilisables d'un chantier à l'autre) ;
--    l'instantané de pro forma et la demande de prix fournisseur ne le contiennent pas (liste explicite de colonnes).
--  Règle : droits accordés colonne par colonne.
-- =====================================================================
alter table public.quote_items add column metre jsonb
  check (metre is null or (
    jsonb_typeof(metre) = 'object' and pg_column_size(metre) <= 16384
    and jsonb_typeof(metre -> 'rows') = 'array' and jsonb_array_length(metre -> 'rows') <= 60));
grant insert (metre) on public.quote_items to authenticated;
grant update (metre) on public.quote_items to authenticated;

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
  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown, kind, pct, client_supplied, metre, section_id)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct, i.client_supplied, i.metre,
         (select m.new_id from map m where m.old_id = i.section_id)
    from public.quote_items i where i.quote_id = p_source
   order by i.position, i.created_at;

  return p_new_id;
end $$;
