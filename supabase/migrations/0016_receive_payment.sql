-- =====================================================================
--  0016 — « J'ai reçu un paiement » depuis le chantier
--  Un paiement ne se saisit que sur une facture ÉMISE (0010). Pour qu'un artisan puisse noter l'argent reçu (acompte,
--  main d'œuvre…) sans préparer de facture, cette RPC fait les trois gestes d'un seul bloc :
--    1. une facture ponctuelle (mode « fixed », montant TTC reçu) sur le devis ACCEPTÉ ;
--    2. son émission (numéro FAC-AAAA-NNNN, identité figée, par les triggers existants) ;
--    3. le paiement.
--  SECURITY INVOKER : tout passe par les droits colonne par colonne, la RLS et les triggers de l'appelant (aucun contournement).
--  Atomique : si l'une des étapes est refusée (devis non accepté, total du devis dépassé…), rien n'est créé.
--  L'identifiant de la facture est fourni par l'appelant : un envoi rejoué n'enregistre pas deux paiements.
-- =====================================================================
create function public.receive_payment(
  p_quote     uuid,
  p_amount    numeric,
  p_method    text,
  p_paid_on   date default current_date,
  p_label     text default null,
  p_provider  text default null,
  p_reference text default null,
  p_invoice   uuid default gen_random_uuid()
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_tenant uuid; v_pos integer; v_user uuid := (select auth.uid());
begin
  select tenant_id into v_tenant from public.quotes where id = p_quote;
  if v_tenant is null or v_user is null then
    raise exception 'quote_not_found' using errcode = 'P0001';
  end if;
  select coalesce(max(position), 0) + 1 into v_pos from public.invoices where quote_id = p_quote and tenant_id = v_tenant;

  insert into public.invoices (id, tenant_id, quote_id, label, position, mode, requested, created_by)
  values (p_invoice, v_tenant, p_quote, left(coalesce(nullif(btrim(p_label), ''), 'Paiement reçu'), 120), v_pos, 'fixed', p_amount, v_user);

  update public.invoices set status = 'issued' where id = p_invoice and tenant_id = v_tenant;

  insert into public.payments (tenant_id, invoice_id, paid_on, method, amount, provider, reference, created_by)
  values (v_tenant, p_invoice, p_paid_on, p_method, p_amount,
          case when p_method in ('mobile_money', 'bank_transfer') then nullif(btrim(p_provider), '') end,
          nullif(btrim(p_reference), ''), v_user);
  return p_invoice;
end $$;
revoke all on function public.receive_payment(uuid, numeric, text, date, text, text, text, uuid) from public, anon;
grant execute on function public.receive_payment(uuid, numeric, text, date, text, text, text, uuid) to authenticated;
