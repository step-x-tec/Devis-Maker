-- =====================================================================
--  DevisPro V2 — 0017_client_supplied.sql
--  « Fourni par le client » : sur un chantier, c'est souvent le client qui achète le matériel. La ligne reste dans le devis
--  (quantités, suivi, inventaire) mais n'entre PAS dans le total à payer : montant de ligne = 0, exclue du total des articles
--  (donc aussi de la base des lignes de main d'œuvre en %), des sous-totaux de lot, des dépenses prévues et de la rentabilité.
--  - `computeTotals` / `computeLineAmounts` (packages/core/src/totals.ts) restent le miroir EXACT de `private.compute_quote_totals`.
--  - Une ligne de main d'œuvre ne peut pas être « fournie par le client » (contrainte).
--  - Modifiable seulement tant que le devis n'est pas accepté (comme toute ligne, trigger de verrouillage existant).
--  - duplicate_quote recopie l'indicateur ; les modèles ne le gardent pas (ils sont réutilisables d'un client à l'autre).
--  - Pro forma : l'instantané garde l'indicateur ; demande de prix fournisseur : une ligne fournie par le client est refusée.
--  Règle : droits accordés colonne par colonne.
-- =====================================================================
alter table public.quote_items add column client_supplied boolean not null default false;
alter table public.quote_items add constraint quote_items_supplied_only_article check (not client_supplied or kind = 'article');
grant insert (client_supplied) on public.quote_items to authenticated;
grant update (client_supplied) on public.quote_items to authenticated;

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
    from public.quote_items i where i.quote_id = new.id and i.kind = 'article' and not i.client_supplied;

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
  insert into public.quote_items (tenant_id, quote_id, position, label, unit, qty, unit_price, breakdown, kind, pct, client_supplied, section_id)
  select i.tenant_id, p_new_id, i.position, i.label, i.unit, i.qty, i.unit_price, i.breakdown, i.kind, i.pct, i.client_supplied,
         (select m.new_id from map m where m.old_id = i.section_id)
    from public.quote_items i where i.quote_id = p_source
   order by i.position, i.created_at;

  return p_new_id;
end $$;

create or replace function private.proformas_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q          public.quotes%rowtype;
  v_seq      integer;
  v_profile  public.company_profiles%rowtype;
  v_client   public.clients%rowtype;
  v_tname    text;
  v_inv      public.invoices%rowtype;
begin
  if tg_op = 'INSERT' then
    -- Les triggers BEFORE passent avant la policy : sans ce contrôle, une autre entreprise sonderait l'état d'un devis
    if (select auth.uid()) is not null and not private.can_write(new.tenant_id) then
      raise exception 'new row violates row-level security policy for table "proformas"' using errcode = '42501';
    end if;
    new.status := 'draft'; new.number := null; new.issued_on := null; new.total := null;
    new.snapshot := null; new.issuer := null; new.recipient := null; new.invoice_id := null;
    return new;
  end if;

  if (new.tenant_id, new.quote_id) is distinct from (old.tenant_id, old.quote_id) then
    raise exception 'proforma_frozen' using errcode = 'P0001';
  end if;

  if old.status = 'void' then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'proforma_void' using hint = 'Une pro forma annulée ne peut plus être modifiée.', errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.status = 'converted' then
    -- Seul le retour à « émise » est possible, déclenché par la suppression de la facture liée (trigger, profondeur > 1)
    if new.status = 'issued' and new.invoice_id is null and pg_trigger_depth() > 1
       and (to_jsonb(new) - 'updated_at' - 'status' - 'invoice_id') = (to_jsonb(old) - 'updated_at' - 'status' - 'invoice_id') then
      return new;
    end if;
    raise exception 'proforma_converted' using hint = 'Cette pro forma a été convertie en facture.', errcode = 'P0001';
  end if;

  if old.status = 'issued' then
    if (to_jsonb(new) - 'updated_at' - 'status' - 'invoice_id') is distinct from (to_jsonb(old) - 'updated_at' - 'status' - 'invoice_id') then
      raise exception 'proforma_frozen' using hint = 'Une pro forma émise ne peut plus être modifiée.', errcode = 'P0001';
    end if;
    if new.status = 'issued' and new.invoice_id is null then return new; end if;
    if new.status = 'void' and new.invoice_id is null then return new; end if;
    if new.status = 'converted' and new.invoice_id is not null then
      -- Posé par la RPC seulement : la facture existe, du même devis et de la même entreprise
      select * into v_inv from public.invoices where id = new.invoice_id and tenant_id = new.tenant_id and quote_id = new.quote_id;
      if found then return new; end if;
    end if;
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  -- old.status = 'draft'
  if new.invoice_id is not null then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if new.status = 'draft' then
    new.number := null; new.issued_on := null; new.total := null; new.snapshot := null; new.issuer := null; new.recipient := null;
    return new;
  end if;
  if new.status <> 'issued' then
    raise exception 'invalid_transition' using hint = 'Supprimez un brouillon au lieu de l''annuler.', errcode = 'P0001';
  end if;

  -- Émission : instantané du devis, numéro séquentiel par entreprise
  select * into q from public.quotes where id = new.quote_id and tenant_id = new.tenant_id for update;
  if not found then raise exception 'quote_not_found' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.quote_items where quote_id = q.id) then
    raise exception 'nothing_to_issue' using hint = 'Le devis n''a aucune ligne.', errcode = 'P0001';
  end if;

  update public.tenants set proforma_seq = proforma_seq + 1 where id = new.tenant_id returning proforma_seq into v_seq;
  new.number := 'PF-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
  new.issued_on := current_date;
  new.total := q.total;
  new.snapshot := jsonb_build_object(
    'quote', jsonb_build_object('number', q.number, 'title', q.title, 'currency', q.currency, 'tva_rate', q.tva_rate,
               'discount_pct', q.discount_pct, 'numbering', q.numbering, 'notes', q.notes, 'subtotal', q.subtotal,
               'discount_amount', q.discount_amount, 'tax_amount', q.tax_amount, 'total', q.total),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'label', i.label, 'unit', i.unit, 'qty', i.qty,
               'unit_price', i.unit_price, 'breakdown', i.breakdown, 'kind', i.kind, 'pct', i.pct, 'position', i.position,
               'section_id', i.section_id, 'client_supplied', i.client_supplied) order by i.position, i.created_at)
               from public.quote_items i where i.quote_id = q.id), '[]'::jsonb),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'position', s.position)
               order by s.position, s.created_at)
               from public.quote_sections s where s.quote_id = q.id), '[]'::jsonb));

  select * into v_profile from public.company_profiles where tenant_id = new.tenant_id;
  select t.name into v_tname from public.tenants t where t.id = new.tenant_id;
  new.issuer := jsonb_build_object('name', v_tname, 'legal_name', v_profile.legal_name, 'tagline', v_profile.tagline,
                  'address', v_profile.address, 'phone', v_profile.phone, 'email', v_profile.email, 'website', v_profile.website,
                  'tax_id', v_profile.tax_id, 'registration_no', v_profile.registration_no, 'payment_info', v_profile.payment_info,
                  'footer_text', v_profile.footer_text);
  if q.client_id is not null then
    select * into v_client from public.clients where id = q.client_id and tenant_id = new.tenant_id;
    if found then
      new.recipient := jsonb_build_object('name', v_client.name, 'address', v_client.address, 'phone', v_client.phone,
                         'email', v_client.email, 'tax_id', v_client.tax_id);
    end if;
  end if;
  return new;
end $$;

create or replace function public.create_price_request(
  p_id uuid, p_quote uuid, p_supplier text, p_title text, p_note text default null,
  p_markup numeric default 0, p_auto_apply boolean default false, p_expires_days integer default 14, p_items uuid[] default '{}'
) returns text language plpgsql security definer set search_path = '' as $$
declare q public.quotes%rowtype; v_token text; v_n integer;
begin
  select * into q from public.quotes where id = p_quote;
  if not found or (select auth.uid()) is null or not private.can_write(q.tenant_id) then
    raise exception 'quote_not_found' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_items), 0) not between 1 and 500 then
    raise exception 'invalid_items' using hint = 'Choisissez entre 1 et 500 lignes.', errcode = 'P0001';
  end if;
  if p_expires_days is null or p_expires_days not between 1 and 90 then
    raise exception 'invalid_expiry' using hint = 'La validité du lien va de 1 à 90 jours.', errcode = 'P0001';
  end if;

  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.price_requests (id, tenant_id, quote_id, token_hash, supplier_name, title, note, markup_pct, auto_apply, expires_at, created_by)
  values (p_id, q.tenant_id, q.id, sha256(convert_to(v_token, 'UTF8')), btrim(p_supplier), btrim(p_title), nullif(btrim(p_note), ''),
          coalesce(p_markup, 0), coalesce(p_auto_apply, false), now() + make_interval(days => p_expires_days), (select auth.uid()));

  insert into public.price_request_lines (tenant_id, request_id, item_id, position, label, unit, qty)
  select q.tenant_id, p_id, i.id, row_number() over (order by i.position, i.created_at, i.id), i.label, i.unit, i.qty
    from public.quote_items i
   where i.quote_id = q.id and i.id = any (p_items) and i.kind = 'article' and not i.client_supplied;
  get diagnostics v_n = row_count;
  if v_n <> (select count(distinct x) from unnest(p_items) x) then
    raise exception 'invalid_items' using hint = 'Une ligne choisie n''existe pas, n''est pas un article ou est fournie par le client.', errcode = 'P0001';
  end if;

  perform private.write_audit(q.tenant_id, 'price_requests.create', 'price_requests', p_id::text,
    jsonb_build_object('supplier', btrim(p_supplier), 'lines', v_n));
  return v_token;
end $$;
