-- =====================================================================
--  Édifaro — 0021_amendments.sql  (avenants au devis accepté)
--   Un AVENANT est un document séparé rattaché à un devis ACCEPTÉ : le devis d'origine ne bouge jamais.
--   Marché = devis + avenants ACCEPTÉS. Plus-values (lignes en +) et moins-values (lignes en −) : le total d'un avenant peut être négatif.
--   États : draft (modifiable) → accepted (figé ; accord du client marqué à la main) → void (annulé),
--           ou draft → rejected (refusé) → draft (repris).
--
--  Règles d'or
--   - Le client n'écrit JAMAIS le numéro (AV-AAAA-NNNN), les montants (sous-total, TVA, total), la devise ni le taux de TVA : triggers.
--   - Les lignes ne se modifient qu'en brouillon ; un avenant accepté est figé.
--   - Le plafond de facturation devient le total du MARCHÉ (`private.market_totals`) : `private.invoices_guard` est redéfinie
--     (même corps que 0010, `q.total`/`q.tax_amount` remplacés par le total du marché) ; `previewInvoice` (core) reste identique.
--   - Accepter ou annuler un avenant ne peut jamais faire passer le marché SOUS le total déjà facturé (`amendment_below_invoiced`).
--   - Tant qu'un devis a un avenant en brouillon ou accepté, il reste « accepté » (`amendment_exists`).
--   - Aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

alter table public.tenants add column amendment_seq integer not null default 0;

create type public.amendment_status as enum ('draft', 'accepted', 'rejected', 'void');

-- ---------------------------------------------------------------------
-- 1. Avenants et leurs lignes
-- ---------------------------------------------------------------------
create table public.amendments (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  quote_id    uuid not null,
  number      text not null default '',                               -- attribué à la création (AV-2026-0001)
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  reason      text check (char_length(reason) <= 2000),
  status      public.amendment_status not null default 'draft',
  currency    char(3) not null default 'XOF' check (currency ~ '^[A-Z]{3}$'),   -- copiée du devis
  tva_rate    numeric(5,2) not null default 18 check (tva_rate between 0 and 100), -- copié du devis
  issued_on   date not null default current_date check (issued_on >= date '2000-01-01'),
  accepted_on date,                                                   -- date de l'accord du client (saisie à la main)
  subtotal    numeric(14,2) not null default 0,                       -- HT signé, calculé
  tax_amount  numeric(14,2) not null default 0,                       -- TVA signée, calculée
  total       numeric(14,2) not null default 0,                       -- TTC signé, calculé
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((status = 'accepted') = (accepted_on is not null) or status = 'void'),
  unique (id, tenant_id),
  unique (tenant_id, number),
  constraint amendments_quote_fk foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade
);
create index amendments_quote_idx on public.amendments (quote_id, created_at);
create index amendments_tenant_idx on public.amendments (tenant_id, created_at desc);
create trigger trg_touch before update on public.amendments
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.amendments
  for each row execute function private.enforce_row_cap('amendments', '5000');

create table public.amendment_items (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null,
  amendment_id uuid not null,
  position     integer not null default 0,
  label        text not null check (char_length(btrim(label)) between 1 and 300),
  unit         text not null default 'u' check (char_length(unit) <= 20),
  qty          numeric(12,3) not null default 1 check (qty >= 0),
  unit_price   numeric(14,2) not null default 0 check (unit_price >= 0),
  sign         smallint not null default 1 check (sign in (1, -1)),   -- 1 = plus-value, -1 = moins-value
  base_item_id uuid references public.quote_items(id) on delete set null,   -- ligne du devis concernée (moins-value seulement)
  created_at   timestamptz not null default now(),
  check (base_item_id is null or sign = -1),
  constraint amendment_items_amendment_fk foreign key (amendment_id, tenant_id) references public.amendments (id, tenant_id) on delete cascade
);
create index amendment_items_amendment_idx on public.amendment_items (amendment_id, position, created_at);
create trigger trg_cap before insert on public.amendment_items
  for each row execute function private.enforce_row_cap('amendment_items', '50000');

-- ---------------------------------------------------------------------
-- 2. Total du marché = devis + avenants acceptés (jamais appelable par le client)
-- ---------------------------------------------------------------------
create function private.market_totals(p_tenant uuid, p_quote uuid)
returns table (total numeric, tax numeric)
language sql stable security definer set search_path = '' as $$
  select q.total + coalesce((select sum(a.total) from public.amendments a
                              where a.quote_id = q.id and a.tenant_id = q.tenant_id and a.status = 'accepted'), 0),
         q.tax_amount + coalesce((select sum(a.tax_amount) from public.amendments a
                              where a.quote_id = q.id and a.tenant_id = q.tenant_id and a.status = 'accepted'), 0)
    from public.quotes q
   where q.id = p_quote and q.tenant_id = p_tenant;
$$;
revoke all on function private.market_totals(uuid, uuid) from public, anon, authenticated;

-- Montant déjà réservé par les factures non annulées (le solde PLANIFIÉ est un reste flottant : il ne réserve rien)
create function private.invoiced_total(p_tenant uuid, p_quote uuid)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(i.total), 0) from public.invoices i
   where i.quote_id = p_quote and i.tenant_id = p_tenant and i.status <> 'void'
     and not (i.mode = 'balance' and i.status = 'planned');
$$;
revoke all on function private.invoiced_total(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Garde de l'avenant : numéro, états, montants
-- ---------------------------------------------------------------------
create function private.amendments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q        public.quotes%rowtype;
  v_seq    integer;
  v_others numeric;
  v_sub    numeric;
  v_count  integer;
begin
  if tg_op = 'INSERT' then
    -- Les triggers BEFORE passent avant la policy d'insertion : pas de sondage de l'état d'un devis d'une autre entreprise
    if (select auth.uid()) is not null and not private.can_write(new.tenant_id) then
      raise exception 'new row violates row-level security policy for table "amendments"' using errcode = '42501';
    end if;
    select * into q from public.quotes where id = new.quote_id and tenant_id = new.tenant_id for update;
    if not found then raise exception 'quote_not_found' using errcode = 'P0001'; end if;
    if q.status <> 'accepted' then
      raise exception 'quote_not_accepted' using hint = 'Un avenant se rattache à un devis accepté.', errcode = 'P0001';
    end if;
    update public.tenants set amendment_seq = amendment_seq + 1 where id = new.tenant_id returning amendment_seq into v_seq;
    new.number := 'AV-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
    new.status := 'draft';
    new.accepted_on := null;
    new.currency := q.currency;
    new.tva_rate := q.tva_rate;
    new.subtotal := 0; new.tax_amount := 0; new.total := 0;
    return new;
  end if;

  -- UPDATE : le devis est verrouillé (sérialise avec la création de factures et les autres avenants)
  select * into q from public.quotes where id = old.quote_id and tenant_id = old.tenant_id for update;

  if (new.tenant_id, new.quote_id) is distinct from (old.tenant_id, old.quote_id) then
    raise exception 'amendment_frozen' using errcode = 'P0001';
  end if;
  new.number := old.number; new.currency := old.currency; new.tva_rate := old.tva_rate; new.created_by := old.created_by;

  if old.status = 'void' then
    if (to_jsonb(new) - 'updated_at') is distinct from (to_jsonb(old) - 'updated_at') then
      raise exception 'amendment_frozen' using hint = 'Un avenant annulé ne peut plus être modifié.', errcode = 'P0001';
    end if;
    return new;
  end if;

  -- Transitions permises
  if new.status is distinct from old.status and not
     ((old.status = 'draft'    and new.status in ('accepted', 'rejected'))
   or (old.status = 'rejected' and new.status = 'draft')
   or (old.status = 'accepted' and new.status = 'void')) then
    raise exception 'amendment_frozen' using hint = 'Changement d''état impossible pour cet avenant.', errcode = 'P0001';
  end if;

  -- Contenu : modifiable seulement en brouillon
  if old.status <> 'draft' and (new.title, new.reason, new.issued_on) is distinct from (old.title, old.reason, old.issued_on) then
    raise exception 'amendment_frozen' using hint = 'Seul un avenant en brouillon se modifie.', errcode = 'P0001';
  end if;

  if old.status = 'draft' then
    -- Montants : toujours recalculés depuis les lignes (jamais lus du client)
    select coalesce(sum(i.sign * round(i.qty * i.unit_price, 2)), 0), count(*) into v_sub, v_count
      from public.amendment_items i where i.amendment_id = new.id and i.tenant_id = new.tenant_id;
    new.subtotal   := v_sub;
    new.tax_amount := round(v_sub * new.tva_rate / 100, 2);
    new.total      := new.subtotal + new.tax_amount;
  else
    new.subtotal := old.subtotal; new.tax_amount := old.tax_amount; new.total := old.total;
  end if;

  if new.status = 'accepted' and old.status = 'draft' then
    if v_count = 0 then
      raise exception 'amendment_empty' using hint = 'Ajoutez au moins une ligne avant d''accepter l''avenant.', errcode = 'P0001';
    end if;
    new.accepted_on := coalesce(new.accepted_on, current_date);
    if new.accepted_on > current_date or new.accepted_on < new.issued_on then
      raise exception 'amendment_bad_date' using hint = 'La date d''accord ne peut être ni future ni antérieure à l''avenant.', errcode = 'P0001';
    end if;
    select coalesce(sum(a.total), 0) into v_others from public.amendments a
     where a.quote_id = new.quote_id and a.tenant_id = new.tenant_id and a.status = 'accepted' and a.id <> new.id;
    if q.total + v_others + new.total < private.invoiced_total(new.tenant_id, new.quote_id) then
      raise exception 'amendment_below_invoiced' using hint = 'Le marché ne peut pas descendre sous le montant déjà facturé.', errcode = 'P0001';
    end if;
  elsif new.status = 'void' and old.status = 'accepted' then
    new.accepted_on := old.accepted_on;
    select coalesce(sum(a.total), 0) into v_others from public.amendments a
     where a.quote_id = new.quote_id and a.tenant_id = new.tenant_id and a.status = 'accepted' and a.id <> new.id;
    if q.total + v_others < private.invoiced_total(new.tenant_id, new.quote_id) then
      raise exception 'amendment_below_invoiced' using hint = 'Le marché ne peut pas descendre sous le montant déjà facturé.', errcode = 'P0001';
    end if;
  elsif new.status in ('draft', 'rejected') then
    new.accepted_on := null;
  else
    new.accepted_on := old.accepted_on;
  end if;
  return new;
end $$;
create trigger trg_amendments_guard before insert or update on public.amendments
  for each row execute function private.amendments_guard();

-- Le total du marché a changé : les tranches PLANIFIÉES (pourcentage, solde) du devis sont recalculées
create function private.amendments_refresh_invoices()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if (old.status = 'accepted') is distinct from (new.status = 'accepted') then
    update public.invoices set position = position
     where quote_id = new.quote_id and tenant_id = new.tenant_id and status = 'planned';
  end if;
  return null;
end $$;
create trigger trg_amendments_refresh after update on public.amendments
  for each row execute function private.amendments_refresh_invoices();

-- Suppression : seulement un brouillon ou un avenant refusé (les policies le disent aussi)
create function private.amendments_delete_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 and old.status not in ('draft', 'rejected') then
    raise exception 'amendment_frozen' using hint = 'Un avenant accepté ne se supprime pas : annulez-le.', errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger trg_amendments_delete_guard before delete on public.amendments
  for each row execute function private.amendments_delete_guard();

-- Journal d'audit : accord, refus, annulation, suppression directe (identifiants et numéros seulement)
create function private.amendments_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    perform private.write_audit(new.tenant_id, 'amendments.' || new.status, 'amendments', new.id::text,
      jsonb_build_object('number', new.number, 'total', new.total, 'from', old.status, 'to', new.status));
  else
    perform private.write_audit(old.tenant_id, 'amendments.delete', 'amendments', old.id::text,
      jsonb_build_object('status', old.status, 'number', old.number));
  end if;
  return null;
end $$;
create trigger trg_amendments_audit_upd after update on public.amendments
  for each row when (old.status is distinct from new.status) execute function private.amendments_audit();
create trigger trg_amendments_audit_del after delete on public.amendments
  for each row when (pg_trigger_depth() = 0) execute function private.amendments_audit();

-- Un devis qui a un avenant en brouillon ou accepté reste « accepté »
create function private.quote_status_amendment_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.amendments where quote_id = new.id and tenant_id = new.tenant_id and status in ('draft', 'accepted')) then
    raise exception 'amendment_exists' using hint = 'Supprimez ou annulez d''abord les avenants de ce devis.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_status_amendment_guard before update of status on public.quotes
  for each row when (old.status = 'accepted' and new.status is distinct from old.status)
  execute function private.quote_status_amendment_guard();

-- ---------------------------------------------------------------------
-- 4. Garde des lignes d'avenant : brouillon seulement, ligne de base du MÊME devis
-- ---------------------------------------------------------------------
create function private.amendment_items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.amendments%rowtype; v_aid uuid; v_tid uuid;
begin
  if tg_op = 'DELETE' then v_aid := old.amendment_id; v_tid := old.tenant_id;
  else v_aid := new.amendment_id; v_tid := new.tenant_id; end if;

  if tg_op = 'INSERT' and (select auth.uid()) is not null and not private.can_write(new.tenant_id) then
    raise exception 'new row violates row-level security policy for table "amendment_items"' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.tenant_id, new.amendment_id) is distinct from (old.tenant_id, old.amendment_id) then
    raise exception 'amendment_frozen' using errcode = 'P0001';
  end if;

  -- Suppression en cascade (avenant ou entreprise supprimés) : pg_trigger_depth() > 1, on laisse faire
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;

  select * into a from public.amendments where id = v_aid and tenant_id = v_tid for update;
  if not found then raise exception 'amendment_not_found' using errcode = 'P0001'; end if;
  if a.status <> 'draft' then
    raise exception 'amendment_locked' using hint = 'Seul un avenant en brouillon se modifie.', errcode = 'P0001';
  end if;

  if tg_op <> 'DELETE' and new.base_item_id is not null then
    if not exists (select 1 from public.quote_items qi where qi.id = new.base_item_id and qi.tenant_id = a.tenant_id and qi.quote_id = a.quote_id) then
      raise exception 'amendment_bad_base' using hint = 'La ligne indiquée n''appartient pas au devis de cet avenant.', errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger trg_amendment_items_guard before insert or update or delete on public.amendment_items
  for each row execute function private.amendment_items_guard();

-- Toute écriture de ligne « touche » l'avenant : son trigger recalcule alors les montants
create function private.amendment_items_touch()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'DELETE' then
    update public.amendments set updated_at = now() where id = old.amendment_id and tenant_id = old.tenant_id;
  else
    update public.amendments set updated_at = now() where id = new.amendment_id and tenant_id = new.tenant_id;
  end if;
  return null;
end $$;
create trigger trg_amendment_items_touch after insert or update or delete on public.amendment_items
  for each row execute function private.amendment_items_touch();

-- ---------------------------------------------------------------------
-- 5. Plafond de facturation = total du marché (devis + avenants acceptés)
-- ---------------------------------------------------------------------
create or replace function private.invoices_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  q          public.quotes%rowtype;
  v_others   numeric;
  v_net_oth  numeric;
  v_rem      numeric;
  v_ht       numeric;
  v_seq      integer;
  v_nested   boolean := pg_trigger_depth() > 1;   -- recalcul du solde déclenché par une autre facture : on n'échoue pas
  v_profile  public.company_profiles%rowtype;
  v_client   public.clients%rowtype;
  v_tname    text;
  v_mtotal   numeric;   -- total TTC du MARCHÉ : devis + avenants acceptés
  v_mtax     numeric;
begin
  if tg_op = 'UPDATE' then
    if old.status = 'void' then
      if (to_jsonb(new) - 'updated_at' - 'created_by') is distinct from (to_jsonb(old) - 'updated_at' - 'created_by') then
        raise exception 'invoice_void' using hint = 'Une facture annulée ne peut plus être modifiée.', errcode = 'P0001';
      end if;
      return new;
    end if;
    if old.status = 'issued' then
      if (new.tenant_id, new.quote_id, new.number, new.label, new.mode, new.pct, new.requested, new.total, new.net, new.tax, new.issued_on, new.issuer, new.recipient)
         is distinct from (old.tenant_id, old.quote_id, old.number, old.label, old.mode, old.pct, old.requested, old.total, old.net, old.tax, old.issued_on, old.issuer, old.recipient) then
        raise exception 'invoice_frozen' using hint = 'Une facture émise ne peut plus être modifiée.', errcode = 'P0001';
      end if;
      if new.status = 'planned' then
        raise exception 'invoice_frozen' using hint = 'Une facture émise ne peut pas redevenir planifiée.', errcode = 'P0001';
      end if;
      if new.status = 'void' and new.paid <> 0 then
        raise exception 'invoice_has_payments' using hint = 'Supprimez d''abord les paiements de cette facture.', errcode = 'P0001';
      end if;
      return new;
    end if;
    -- old.status = 'planned'
    if new.status = 'void' then
      raise exception 'invoice_frozen' using hint = 'Supprimez une tranche planifiée au lieu de l''annuler.', errcode = 'P0001';
    end if;
    if (new.tenant_id, new.quote_id) is distinct from (old.tenant_id, old.quote_id) then
      raise exception 'invoice_frozen' using errcode = 'P0001';
    end if;
  else
    -- Les triggers BEFORE passent avant la policy d'insertion : sans ce contrôle, une autre entreprise pourrait sonder l'état d'un devis par les messages d'erreur
    if (select auth.uid()) is not null and not private.can_write(new.tenant_id) then
      raise exception 'new row violates row-level security policy for table "invoices"' using errcode = '42501';
    end if;
    new.paid := 0;
    new.number := null;
    new.issued_on := null;
    new.status := 'planned';
  end if;

  -- Devis : verrouillé pendant le calcul (deux tranches créées en même temps ne dépassent jamais le total)
  select * into q from public.quotes where id = new.quote_id and tenant_id = new.tenant_id for update;
  if not found then raise exception 'quote_not_found' using errcode = 'P0001'; end if;
  if q.status <> 'accepted' then
    raise exception 'quote_not_accepted' using hint = 'Le devis doit être accepté pour être facturé.', errcode = 'P0001';
  end if;

  -- Le plafond de facturation est le total du MARCHÉ : devis + avenants acceptés (plus-values et moins-values)
  select m.total, m.tax into v_mtotal, v_mtax from private.market_totals(new.tenant_id, new.quote_id) m;

  if new.mode = 'balance' and exists (select 1 from public.invoices i where i.quote_id = new.quote_id and i.tenant_id = new.tenant_id
                                       and i.mode = 'balance' and i.status <> 'void' and i.id <> new.id) then
    raise exception 'balance_exists' using hint = 'Ce devis a déjà une facture de solde.', errcode = 'P0001';
  end if;

  select coalesce(sum(i.total), 0), coalesce(sum(i.net), 0) into v_others, v_net_oth
    from public.invoices i
   where i.quote_id = new.quote_id and i.tenant_id = new.tenant_id and i.status <> 'void' and i.id <> new.id
     -- le solde PLANIFIÉ est un reste flottant : il ne réserve rien aux autres tranches (il se recalcule après elles)
     and not (new.mode <> 'balance' and i.mode = 'balance' and i.status = 'planned');
  v_rem := v_mtotal - v_others;
  v_ht  := v_mtotal - v_mtax;

  if new.mode = 'percent' then
    new.total := round(v_mtotal * new.pct / 100, 2);
    -- Arrondi : le dernier pourcentage d'un échéancier (33,33 + 33,33 + 33,34) peut dépasser le reste d'UN centime
    if new.total > v_rem and new.total - v_rem <= 0.01 then new.total := v_rem; end if;
  elsif new.mode = 'fixed' then
    new.total := new.requested;
  else
    new.total := greatest(v_rem, 0);
  end if;

  if not v_nested then
    -- Un solde planifié peut tomber à 0 quand les autres tranches couvrent le devis : il reste modifiable et supprimable ;
    -- on ne refuse qu'à la création et à l'émission
    if new.total <= 0 and (tg_op = 'INSERT' or new.status = 'issued') then
      raise exception 'nothing_to_invoice' using hint = 'Il ne reste rien à facturer sur ce devis.', errcode = 'P0001';
    end if;
    if new.total > v_rem then
      raise exception 'invoice_exceeds_quote' using hint = 'Le total des factures ne peut pas dépasser le total du marché (devis + avenants acceptés).', errcode = 'P0001';
    end if;
  end if;

  if new.mode = 'balance' then
    new.net := least(new.total, greatest(v_ht - v_net_oth, 0));   -- le solde reprend exactement le HT restant
  elsif v_mtotal > 0 then
    new.net := round(new.total * v_ht / v_mtotal, 2);
  else
    new.net := 0;
  end if;
  new.tax := new.total - new.net;

  -- Émission : numéro séquentiel par entreprise, date du jour
  if tg_op = 'UPDATE' and new.status = 'issued' then
    update public.tenants set invoice_seq = invoice_seq + 1 where id = new.tenant_id returning invoice_seq into v_seq;
    new.number := 'FAC-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');
    new.issued_on := current_date;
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
  end if;
  return new;
end $$;

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.amendments enable row level security;
alter table public.amendment_items enable row level security;

create policy amendments_select on public.amendments for select to authenticated using (private.is_member(tenant_id));
create policy amendments_insert on public.amendments for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy amendments_update on public.amendments for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy amendments_delete on public.amendments for delete to authenticated
  using (private.can_write(tenant_id) and status in ('draft', 'rejected'));

create policy amendment_items_select on public.amendment_items for select to authenticated using (private.is_member(tenant_id));
create policy amendment_items_insert on public.amendment_items for insert to authenticated with check (private.can_write(tenant_id));
create policy amendment_items_update on public.amendment_items for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy amendment_items_delete on public.amendment_items for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne) : number, currency, tva_rate, subtotal, tax_amount, total ne sont jamais écrits par le client
-- =====================================================================
revoke all on public.amendments, public.amendment_items from public, anon, authenticated;

grant select, delete on public.amendments to authenticated;
grant insert (id, tenant_id, quote_id, title, reason, issued_on, created_by) on public.amendments to authenticated;
grant update (title, reason, issued_on, status, accepted_on) on public.amendments to authenticated;

grant select, delete on public.amendment_items to authenticated;
grant insert (id, tenant_id, amendment_id, position, label, unit, qty, unit_price, sign, base_item_id) on public.amendment_items to authenticated;
grant update (position, label, unit, qty, unit_price, sign, base_item_id) on public.amendment_items to authenticated;

-- Realtime : pas de publication (les listes se relisent à la demande)
