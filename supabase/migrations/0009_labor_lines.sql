-- =====================================================================
--  DevisPro V2 — 0009_labor_lines.sql
--  Main d'œuvre ISOLÉE des articles : une ligne de devis est soit un ARTICLE (fourniture/prestation),
--  soit de la MAIN D'ŒUVRE. Une ligne de main d'œuvre est au choix :
--    - à MONTANT FIXE : quantité × prix unitaire (ex. 3 jours × 25 000), comme un article ;
--    - en POURCENTAGE (pct non nul) : pct % du total des ARTICLES, avant remise (ex. 30 % de 1 000 000 = 300 000).
--  La remise puis la TVA s'appliquent ensuite sur articles + main d'œuvre.
--
--  - Les devis existants ne changent pas : toutes leurs lignes deviennent des « articles » (valeur par défaut).
--  - Le pourcentage ne s'applique jamais à une autre main d'œuvre (pas de calcul en cascade).
--  - Arrondi au centime « moitié vers le haut », identique à `computeTotals` (packages/core/src/totals.ts) :
--    modifier l'un = modifier l'autre et leurs tests.
--  - Le montant d'une ligne en pourcentage n'est jamais stocké : il est dérivé (le total du devis, lui, reste
--    écrit par le seul trigger). Une ligne en pourcentage garde qty = 1 et unit_price = 0.
--  Règle : droits accordés colonne par colonne en bas de fichier.
-- =====================================================================
alter table public.quote_items
  add column kind text not null default 'article' check (kind in ('article', 'labor')),
  add column pct  numeric(7,2) check (pct is null or (pct >= 0 and pct <= 1000));
alter table public.quote_items
  add constraint quote_items_pct_only_labor check (pct is null or kind = 'labor');

-- Totaux : articles, puis main d'œuvre (fixe + pourcentage des articles), puis remise et TVA
create or replace function private.compute_quote_totals()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_articles numeric;
  v_labor    numeric;
begin
  -- Un devis accepté est figé : ni taux, ni remise, ni devise, ni client ne peuvent changer
  if tg_op = 'UPDATE' and old.status = 'accepted'
     and (new.tva_rate, new.discount_pct, new.currency, new.client_id)
         is distinct from (old.tva_rate, old.discount_pct, old.currency, old.client_id) then
    raise exception 'quote_locked' using hint = 'Un devis accepté ne peut plus être modifié.';
  end if;

  select coalesce(sum(round(i.qty * i.unit_price, 2)), 0)
    into v_articles
    from public.quote_items i where i.quote_id = new.id and i.kind = 'article';

  select coalesce(sum(case when i.pct is null then round(i.qty * i.unit_price, 2)
                           else round(v_articles * i.pct / 100, 2) end), 0)
    into v_labor
    from public.quote_items i where i.quote_id = new.id and i.kind = 'labor';

  new.subtotal        := v_articles + v_labor;
  new.discount_amount := round(new.subtotal * new.discount_pct / 100, 2);
  new.tax_amount      := round((new.subtotal - new.discount_amount) * new.tva_rate / 100, 2);
  new.total           := new.subtotal - new.discount_amount + new.tax_amount;
  return new;
end $$;

grant insert (kind, pct) on public.quote_items to authenticated;
grant update (kind, pct) on public.quote_items to authenticated;

-- ---------------------------------------------------------------------
-- Modèles de devis : ils reprennent le type de ligne et le pourcentage
-- ---------------------------------------------------------------------
alter table public.quote_template_items
  add column kind text not null default 'article' check (kind in ('article', 'labor')),
  add column pct  numeric(7,2) check (pct is null or (pct >= 0 and pct <= 1000));
alter table public.quote_template_items
  add constraint quote_template_items_pct_only_labor check (pct is null or kind = 'labor');
grant insert (kind, pct) on public.quote_template_items to authenticated;
grant update (kind, pct) on public.quote_template_items to authenticated;

-- Duplication et enregistrement comme modèle : une ligne de main d'œuvre ne redevient jamais un article
-- (mêmes arguments et mêmes droits d'exécution que dans 0005)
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

  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown, kind, pct)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct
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

  insert into public.quote_template_items (tenant_id, template_id, position, label, unit, qty, unit_price, breakdown, kind, pct)
  select i.tenant_id, p_template, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct
    from public.quote_items i where i.quote_id = p_quote
   order by i.position, i.created_at;

  return p_template;
end $$;
