-- =====================================================================
--  DevisPro V2 — 0010_invoices.sql  (factures, acomptes, paiements)
--   1. invoices  : une facture = une TRANCHE de l'échéancier d'un devis ACCEPTÉ.
--                  Mode : pourcentage du devis TTC, montant fixe TTC, ou SOLDE (ce qu'il reste à facturer).
--                  États : planned (échéancier, modifiable/supprimable) → issued (numérotée, figée) → void (annulée).
--   2. payments  : encaissements d'une facture émise (espèces, Mobile Money, virement, chèque).
--
--  Règles d'or
--   - Le client n'écrit JAMAIS les montants calculés (total, HT, TVA, encaissé), le numéro ni la date d'émission :
--     un trigger les calcule (comme `compute_quote_totals` pour les devis).
--   - Σ des tranches non annulées ≤ total du devis ; le solde reprend exactement le reste (HT et TVA compris) :
--     une fois le solde émis, la somme des factures retombe sur le total du devis au centime. Sans solde, chaque
--     tranche est arrondie séparément (écart possible d'un centime sur le HT/la TVA, jamais sur le TTC facturé ≤ devis).
--     Un pourcentage qui dépasserait le reste d'UN centime d'arrondi (3 × 33,33 % puis 33,34 %) est ramené au reste.
--   - Une facture émise est figée (montants, libellé, numéro) ; annulable seulement sans encaissement.
--   - Un devis qui a des factures non annulées ne peut ni quitter l'état « accepté » ni être supprimé.
--   - Aucun droit par défaut ; tout est accordé colonne par colonne en bas de fichier.
-- =====================================================================

alter table public.tenants add column invoice_seq integer not null default 0;

-- ---------------------------------------------------------------------
-- 1. Factures
-- ---------------------------------------------------------------------
create table public.invoices (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  quote_id    uuid not null,
  number      text,                                                    -- attribué à l'émission (FAC-2026-0001)
  label       text not null check (char_length(btrim(label)) between 1 and 120),
  position    integer not null default 0,
  mode        text not null check (mode in ('percent', 'fixed', 'balance')),
  pct         numeric(5,2),
  requested   numeric(14,2),                                           -- montant TTC demandé (mode fixed)
  total       numeric(14,2) not null default 0 check (total >= 0),     -- TTC, calculé
  net         numeric(14,2) not null default 0 check (net >= 0),       -- HT, calculé
  tax         numeric(14,2) not null default 0 check (tax >= 0),       -- TVA, calculée
  paid        numeric(14,2) not null default 0 check (paid >= 0),      -- encaissé, tenu par trigger
  status      text not null default 'planned' check (status in ('planned', 'issued', 'void')),
  issued_on   date,
  due_on      date,
  notes       text check (char_length(notes) <= 1000),
  -- Instantané figé à l'ÉMISSION : identité de l'émetteur et du client telle qu'elle figurait sur la facture.
  -- Modifier ensuite le profil de l'entreprise ou la fiche client ne change donc jamais une facture déjà émise.
  issuer      jsonb,
  recipient   jsonb,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((mode = 'percent' and pct is not null and pct > 0 and pct <= 100 and requested is null)
      or (mode = 'fixed'   and requested is not null and requested > 0 and pct is null)
      or (mode = 'balance' and pct is null and requested is null)),
  check ((status = 'planned') = (number is null and issued_on is null) or status = 'void'),
  check (paid <= total),
  unique (id, tenant_id),
  -- Pas de suppression en cascade d'un devis qui a des factures (NO ACTION : la suppression du devis échoue)
  constraint invoices_quote_fk foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id)
);
create unique index invoices_number_key on public.invoices (tenant_id, number) where number is not null;
create unique index invoices_one_balance on public.invoices (quote_id) where mode = 'balance' and status <> 'void';
create index invoices_quote_idx on public.invoices (quote_id, position, created_at);
create index invoices_tenant_idx on public.invoices (tenant_id, created_at desc);
create trigger trg_touch before update on public.invoices
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.invoices
  for each row execute function private.enforce_row_cap('invoices', '20000');

-- Calcul des montants, états et numérotation : seul chemin d'écriture des montants d'une facture
create function private.invoices_guard()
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

  if new.mode = 'balance' and exists (select 1 from public.invoices i where i.quote_id = new.quote_id and i.tenant_id = new.tenant_id
                                       and i.mode = 'balance' and i.status <> 'void' and i.id <> new.id) then
    raise exception 'balance_exists' using hint = 'Ce devis a déjà une facture de solde.', errcode = 'P0001';
  end if;

  select coalesce(sum(i.total), 0), coalesce(sum(i.net), 0) into v_others, v_net_oth
    from public.invoices i
   where i.quote_id = new.quote_id and i.tenant_id = new.tenant_id and i.status <> 'void' and i.id <> new.id
     -- le solde PLANIFIÉ est un reste flottant : il ne réserve rien aux autres tranches (il se recalcule après elles)
     and not (new.mode <> 'balance' and i.mode = 'balance' and i.status = 'planned');
  v_rem := q.total - v_others;
  v_ht  := q.total - q.tax_amount;

  if new.mode = 'percent' then
    new.total := round(q.total * new.pct / 100, 2);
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
      raise exception 'invoice_exceeds_quote' using hint = 'Le total des factures ne peut pas dépasser le total du devis.', errcode = 'P0001';
    end if;
  end if;

  if new.mode = 'balance' then
    new.net := least(new.total, greatest(v_ht - v_net_oth, 0));   -- le solde reprend exactement le HT restant
  elsif q.total > 0 then
    new.net := round(new.total * v_ht / q.total, 2);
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
create trigger trg_invoices_guard before insert or update on public.invoices
  for each row execute function private.invoices_guard();

-- Une tranche qui change modifie le reste à facturer : le solde PLANIFIÉ du même devis est recalculé
create function private.invoices_rebalance()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_quote uuid; v_tenant uuid; v_self uuid;
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if tg_op = 'DELETE' then v_quote := old.quote_id; v_tenant := old.tenant_id; v_self := old.id;
  else v_quote := new.quote_id; v_tenant := new.tenant_id; v_self := new.id; end if;
  update public.invoices set position = position
   where quote_id = v_quote and tenant_id = v_tenant and mode = 'balance' and status = 'planned' and id <> v_self;
  return null;
end $$;
create trigger trg_invoices_rebalance after insert or update or delete on public.invoices
  for each row execute function private.invoices_rebalance();

-- Suppression : seulement une tranche planifiée
create function private.invoices_delete_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Suppression en cascade (entreprise supprimée) : pg_trigger_depth() > 1, on laisse faire ; la règle protège les suppressions directes
  if pg_trigger_depth() = 1 and old.status <> 'planned' then
    raise exception 'invoice_frozen' using hint = 'Seule une tranche planifiée peut être supprimée ; annulez une facture émise.', errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger trg_invoices_delete_guard before delete on public.invoices
  for each row execute function private.invoices_delete_guard();

-- Journal d'audit (append-only, déjà en place) : émission, annulation, création/suppression de tranche et de paiement.
-- Identifiants et numéros seulement : aucune donnée personnelle.
create function private.invoices_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      perform private.write_audit(new.tenant_id, 'invoices.' || new.status, 'invoices', new.id::text,
        jsonb_build_object('number', new.number, 'total', new.total, 'from', old.status, 'to', new.status));
    end if;
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.tenant_id, 'invoices.delete', 'invoices', old.id::text, jsonb_build_object('status', old.status, 'number', old.number));
  end if;
  return null;
end $$;
create trigger trg_invoices_audit after update or delete on public.invoices
  for each row execute function private.invoices_audit();

-- Tant qu'un devis a des factures non annulées, il reste « accepté » (ses montants ont servi à les calculer)
create function private.quote_status_invoice_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.invoices where quote_id = new.id and status <> 'void') then
    raise exception 'invoice_exists' using hint = 'Supprimez ou annulez d''abord les factures de ce devis.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_status_invoice_guard before update of status on public.quotes
  for each row when (old.status = 'accepted' and new.status is distinct from old.status)
  execute function private.quote_status_invoice_guard();

-- ---------------------------------------------------------------------
-- 2. Paiements
-- ---------------------------------------------------------------------
create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  invoice_id  uuid not null,
  paid_on     date not null default current_date check (paid_on >= date '2000-01-01'),
  method      text not null check (method in ('cash', 'mobile_money', 'bank_transfer', 'cheque')),
  amount      numeric(14,2) not null check (amount > 0),
  provider    text check (char_length(provider) <= 40),               -- opérateur Mobile Money ou banque
  reference   text check (char_length(reference) <= 120),             -- n° de chèque, de transaction, de virement
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (invoice_id, tenant_id) references public.invoices (id, tenant_id) on delete cascade
);
create index payments_invoice_idx on public.payments (invoice_id, paid_on desc, created_at desc);
create index payments_tenant_idx on public.payments (tenant_id, paid_on desc);
create trigger trg_touch before update on public.payments
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.payments
  for each row execute function private.enforce_row_cap('payments', '100000');

-- Un paiement vise une facture ÉMISE et ne la dépasse jamais (facture verrouillée : deux encaissements simultanés restent exacts)
create function private.payments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.invoices%rowtype; v_other numeric;
begin
  if tg_op = 'INSERT' and (select auth.uid()) is not null and not private.can_write(new.tenant_id) then
    raise exception 'new row violates row-level security policy for table "payments"' using errcode = '42501';
  end if;
  select * into v from public.invoices where id = new.invoice_id and tenant_id = new.tenant_id for update;
  if not found then raise exception 'invoice_not_found' using errcode = 'P0001'; end if;
  if tg_op = 'UPDATE' and (new.invoice_id, new.tenant_id) is distinct from (old.invoice_id, old.tenant_id) then
    raise exception 'payment_invoice_fixed' using errcode = 'P0001';
  end if;
  if v.status <> 'issued' then
    raise exception 'invoice_not_issued' using hint = 'Un paiement se saisit sur une facture émise (non annulée).', errcode = 'P0001';
  end if;
  if new.paid_on > current_date + 1 then
    raise exception 'payment_in_future' using hint = 'La date du paiement ne peut pas être dans le futur.', errcode = 'P0001';
  end if;
  select coalesce(sum(p.amount), 0) into v_other from public.payments p where p.invoice_id = new.invoice_id and p.id <> new.id;
  if v_other + new.amount > v.total then
    raise exception 'overpayment' using hint = 'Le total encaissé dépasserait le montant de la facture.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_payments_guard before insert or update on public.payments
  for each row execute function private.payments_guard();

-- Encaissé d'une facture = somme de ses paiements (jamais saisi à la main)
create function private.payments_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_inv uuid;
begin
  if tg_op = 'DELETE' then v_inv := old.invoice_id; else v_inv := new.invoice_id; end if;
  update public.invoices i
     set paid = (select coalesce(sum(p.amount), 0) from public.payments p where p.invoice_id = v_inv)
   where i.id = v_inv;
  return null;
end $$;
create trigger trg_payments_sync after insert or update or delete on public.payments
  for each row execute function private.payments_sync();

create function private.payments_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Suppression en cascade (facture/entreprise supprimée) : rien à tracer ici, la facture l'est déjà
  if tg_op = 'INSERT' then
    perform private.write_audit(new.tenant_id, 'payments.insert', 'payments', new.id::text, jsonb_build_object('invoice_id', new.invoice_id, 'amount', new.amount, 'method', new.method));
  elsif pg_trigger_depth() = 1 then
    perform private.write_audit(old.tenant_id, 'payments.delete', 'payments', old.id::text, jsonb_build_object('invoice_id', old.invoice_id, 'amount', old.amount, 'method', old.method));
  end if;
  return null;
end $$;
create trigger trg_payments_audit after insert or delete on public.payments
  for each row execute function private.payments_audit();

-- =====================================================================
--  RLS
-- =====================================================================
alter table public.invoices enable row level security;
alter table public.payments enable row level security;

create policy invoices_select on public.invoices for select to authenticated using (private.is_member(tenant_id));
create policy invoices_insert on public.invoices for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy invoices_update on public.invoices for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy invoices_delete on public.invoices for delete to authenticated
  using (private.can_write(tenant_id) and status = 'planned');

create policy payments_select on public.payments for select to authenticated using (private.is_member(tenant_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (private.can_write(tenant_id) and created_by = (select auth.uid()));
create policy payments_update on public.payments for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy payments_delete on public.payments for delete to authenticated using (private.can_write(tenant_id));

-- =====================================================================
--  GRANT (colonne par colonne) : total, net, tax, paid, number, issued_on ne sont jamais écrits par le client
-- =====================================================================
revoke all on public.invoices, public.payments from public, anon, authenticated;

grant select, delete on public.invoices to authenticated;
grant insert (id, tenant_id, quote_id, label, position, mode, pct, requested, due_on, notes, created_by) on public.invoices to authenticated;
grant update (label, position, mode, pct, requested, due_on, notes, status) on public.invoices to authenticated;

grant select, delete on public.payments to authenticated;
grant insert (id, tenant_id, invoice_id, paid_on, method, amount, provider, reference, created_by) on public.payments to authenticated;
grant update (paid_on, method, amount, provider, reference) on public.payments to authenticated;
