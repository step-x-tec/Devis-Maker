-- =====================================================================
--  DevisPro V2 — 0014_proformas.sql  (factures pro forma)
--   Une pro forma est un document FIGÉ et NUMÉROTÉ (PF-AAAA-NNNN) tiré d'un devis : à l'émission, la base enregistre un
--   instantané des lignes, des lots, des totaux, de l'émetteur et du client. Modifier ensuite le devis ne change pas la
--   pro forma déjà émise. Plusieurs pro forma par devis sont possibles. Elle n'a aucune valeur de facture.
--   États : draft (modifiable, supprimable) → issued (numérotée, figée) → converted (facture créée) | void (annulée).
--   Conversion : RPC `convert_proforma` → crée une tranche de facture PLANIFIÉE du montant de la pro forma (devis accepté
--   et inchangé depuis l'émission) ; supprimer cette tranche remet la pro forma à « émise ».
--  Règles d'or (comme 0010) : le client n'écrit jamais le numéro, le total, l'instantané ni le lien vers la facture.
-- =====================================================================

alter table public.tenants add column proforma_seq integer not null default 0;

create table public.proformas (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  quote_id    uuid not null,
  number      text,                                                    -- attribué à l'émission (PF-2026-0001)
  status      text not null default 'draft' check (status in ('draft', 'issued', 'converted', 'void')),
  valid_until date,
  notes       text check (char_length(notes) <= 1000),
  issued_on   date,
  total       numeric(14,2) check (total >= 0),                        -- TTC à l'émission
  snapshot    jsonb,                                                   -- devis, lignes et lots tels qu'à l'émission
  issuer      jsonb,
  recipient   jsonb,
  invoice_id  uuid,                                                    -- facture créée par la conversion (écrit par la RPC seule)
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((status = 'draft') = (number is null and snapshot is null and issued_on is null and total is null)),
  check ((status = 'converted') = (invoice_id is not null)),
  unique (id, tenant_id),
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create unique index proformas_number_key on public.proformas (tenant_id, number) where number is not null;
create index proformas_quote_idx on public.proformas (quote_id, created_at);
create index proformas_tenant_idx on public.proformas (tenant_id, created_at desc);
create trigger trg_touch before update on public.proformas
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.proformas
  for each row execute function private.enforce_row_cap('proformas', '20000');

create function private.proformas_guard()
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
               'section_id', i.section_id) order by i.position, i.created_at)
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
create trigger trg_proformas_guard before insert or update on public.proformas
  for each row execute function private.proformas_guard();

-- Facture liée supprimée (tranche planifiée) : la pro forma redevient « émise » et peut être convertie à nouveau
create function private.proformas_unlink_invoice()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.proformas set status = 'issued', invoice_id = null
   where invoice_id = old.id and tenant_id = old.tenant_id and status = 'converted';
  return old;
end $$;
create trigger trg_proformas_unlink before delete on public.invoices
  for each row execute function private.proformas_unlink_invoice();

-- Suppression directe : seulement un brouillon (la policy le dit aussi ; ceci protège les chemins sans policy)
create function private.proformas_delete_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and old.status <> 'draft' then
    raise exception 'proforma_frozen' using hint = 'Seul un brouillon peut être supprimé ; annulez une pro forma émise.', errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger trg_proformas_delete_guard before delete on public.proformas
  for each row execute function private.proformas_delete_guard();

create function private.proformas_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      perform private.write_audit(new.tenant_id, 'proformas.' || new.status, 'proformas', new.id::text,
        jsonb_build_object('number', new.number, 'total', new.total, 'from', old.status, 'to', new.status));
    end if;
  elsif pg_trigger_depth() = 1 then
    perform private.write_audit(old.tenant_id, 'proformas.delete', 'proformas', old.id::text, jsonb_build_object('status', old.status, 'number', old.number));
  end if;
  return null;
end $$;
create trigger trg_proformas_audit after update or delete on public.proformas
  for each row execute function private.proformas_audit();

-- ---------------------------------------------------------------------
-- RLS et droits (colonne par colonne)
-- ---------------------------------------------------------------------
alter table public.proformas enable row level security;
create policy proformas_select on public.proformas for select to authenticated using (private.is_member(tenant_id));
create policy proformas_insert on public.proformas for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy proformas_update on public.proformas for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy proformas_delete on public.proformas for delete to authenticated
  using (private.can_write(tenant_id) and status = 'draft');

revoke all on public.proformas from public, anon, authenticated;
grant select, delete on public.proformas to authenticated;
grant insert (id, tenant_id, quote_id, valid_until, notes, created_by) on public.proformas to authenticated;
grant update (valid_until, notes, status) on public.proformas to authenticated;

-- ---------------------------------------------------------------------
-- Conversion en facture : une tranche PLANIFIÉE du montant exact de la pro forma (le devis doit être accepté et inchangé)
-- ---------------------------------------------------------------------
create function public.convert_proforma(p_proforma uuid, p_invoice uuid default gen_random_uuid())
returns uuid language plpgsql security definer set search_path = '' as $$
declare pf public.proformas%rowtype; q public.quotes%rowtype; v_pos integer;
begin
  select * into pf from public.proformas where id = p_proforma for update;
  if not found or (select auth.uid()) is null or not private.can_write(pf.tenant_id) then
    raise exception 'proforma_not_found' using errcode = 'P0001';
  end if;
  if pf.status <> 'issued' then
    raise exception 'proforma_not_issued' using hint = 'Seule une pro forma émise (non convertie, non annulée) peut être convertie.', errcode = 'P0001';
  end if;
  select * into q from public.quotes where id = pf.quote_id and tenant_id = pf.tenant_id for update;
  if q.status <> 'accepted' then
    raise exception 'quote_not_accepted' using hint = 'Le devis doit être accepté pour être facturé.', errcode = 'P0001';
  end if;
  if q.total is distinct from pf.total then
    raise exception 'proforma_outdated' using hint = 'Le devis a changé depuis l''émission : émettez une nouvelle pro forma.', errcode = 'P0001';
  end if;
  select coalesce(max(position), 0) + 1 into v_pos from public.invoices where quote_id = q.id and tenant_id = q.tenant_id;

  insert into public.invoices (id, tenant_id, quote_id, label, position, mode, requested, created_by)
  values (p_invoice, pf.tenant_id, pf.quote_id, left('Pro forma ' || pf.number, 120), v_pos, 'fixed', pf.total, (select auth.uid()));

  update public.proformas set status = 'converted', invoice_id = p_invoice where id = pf.id;
  return p_invoice;
end $$;
revoke all on function public.convert_proforma(uuid, uuid) from public, anon;
grant execute on function public.convert_proforma(uuid, uuid) to authenticated;
