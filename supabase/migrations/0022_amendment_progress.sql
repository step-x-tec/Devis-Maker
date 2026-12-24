-- =====================================================================
--  Édifaro — 0022_amendment_progress.sql  (suivi de chantier des avenants)
--   Les lignes d'un avenant ACCEPTÉ portent leur propre avancement (pct, note, date de réalisation, quantités achetées/utilisées),
--   comme `item_progress` pour le devis. Aucune étape ni phase : un avancement en pourcentage suffit pour un avenant.
--   - Seules les plus-values (sign = 1) ont un avancement ; une moins-value n'en a jamais (contrainte).
--   - L'avancement ne s'écrit que sur un avenant accepté ; le contenu (libellé, quantité, prix, signe) reste figé.
--   - La date de réalisation se pose à 100 % et s'efface en dessous (comme `item_progress_guard`).
--   - Annuler un avenant qui a des travaux enregistrés est refusé (`amendment_has_progress`).
--   - L'avancement se lit avec les lignes (RLS membre) ; aucun montant n'est écrit par le client.
-- =====================================================================

alter table public.amendment_items
  add column pct           numeric(5,2) not null default 0 check (pct between 0 and 100),
  add column note          text check (char_length(note) <= 500),
  add column done_on       date check (done_on >= date '2000-01-01'),
  add column qty_purchased numeric(12,3) not null default 0 check (qty_purchased >= 0),
  add column qty_used      numeric(12,3) not null default 0 check (qty_used >= 0),
  add constraint amendment_items_progress_only_plus
    check (sign = 1 or (pct = 0 and note is null and done_on is null and qty_purchased = 0 and qty_used = 0));

grant update (pct, note, done_on, qty_purchased, qty_used) on public.amendment_items to authenticated;

create or replace function private.amendment_items_guard()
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

  if tg_op = 'UPDATE' and a.status = 'accepted' then
    -- Avenant accepté : le contenu est figé, seul l'avancement bouge
    if (new.position, new.label, new.unit, new.qty, new.unit_price, new.sign, new.base_item_id)
       is distinct from (old.position, old.label, old.unit, old.qty, old.unit_price, old.sign, old.base_item_id) then
      raise exception 'amendment_locked' using hint = 'Un avenant accepté ne se modifie plus : seul l''avancement se saisit.', errcode = 'P0001';
    end if;
  elsif a.status <> 'draft' then
    raise exception 'amendment_locked' using hint = 'Seul un avenant en brouillon se modifie.', errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' then
    if a.status = 'draft' and (new.pct, new.note, new.done_on, new.qty_purchased, new.qty_used)
                              is distinct from (old.pct, old.note, old.done_on, old.qty_purchased, old.qty_used) then
      raise exception 'progress_not_allowed' using hint = 'L''avancement se saisit une fois l''avenant accepté.', errcode = 'P0001';
    end if;
    if new.pct is distinct from old.pct then
      if new.pct >= 100 and old.pct < 100 and new.done_on is null then new.done_on := current_date; end if;
      if new.pct < 100 and old.pct >= 100 then new.done_on := null; end if;
    end if;
  end if;

  if a.status = 'draft' and tg_op <> 'DELETE' and new.base_item_id is not null then
    if not exists (select 1 from public.quote_items qi where qi.id = new.base_item_id and qi.tenant_id = a.tenant_id and qi.quote_id = a.quote_id) then
      raise exception 'amendment_bad_base' using hint = 'La ligne indiquée n''appartient pas au devis de cet avenant.', errcode = 'P0001';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create or replace function private.amendments_guard()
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
    -- Des travaux déjà enregistrés sur les lignes de cet avenant : on les remet à zéro avant d'annuler (rien ne disparaît en silence)
    if exists (select 1 from public.amendment_items i where i.amendment_id = new.id and i.tenant_id = new.tenant_id
                  and (i.pct > 0 or i.qty_purchased > 0 or i.qty_used > 0)) then
      raise exception 'amendment_has_progress' using hint = 'Remettez d''abord l''avancement de ces lignes à 0 pour annuler l''avenant.', errcode = 'P0001';
    end if;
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
