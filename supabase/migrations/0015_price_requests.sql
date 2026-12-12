-- =====================================================================
--  DevisPro V2 — 0015_price_requests.sql  (demande de prix à un fournisseur)
--   Le devis part SANS prix chez un fournisseur : lien secret, pas de compte. Le fournisseur voit uniquement les
--   désignations, quantités et unités des lignes choisies (jamais nos prix, le client ni les autres devis), saisit ses
--   prix et valide UNE fois. Les prix reviennent dans le devis : « Appliquer » (marge optionnelle) ou automatiquement.
--
--  SÉCURITÉ — première exception à « aucun droit à anon » (voulue, validée par l'utilisateur) :
--   * seules DEUX fonctions sont exécutables par anon : rfq_get(token) et rfq_submit(token, …). Aucune table n'est ouverte.
--   * le jeton (64 car. hexadécimaux = 244 bits aléatoires) n'est JAMAIS stocké : seule son empreinte SHA-256 l'est, et la
--     colonne token_hash n'est lisible par personne côté client. Le lien n'est montré qu'à la création / à la régénération.
--   * un jeton est lié à UNE demande ; expirable (≤ 90 j), révocable, régénérable ; la réponse ne s'envoie qu'une fois.
--   * le fournisseur n'écrit que ses prix/notes ; il ne peut ni lire ni écrire autre chose.
--   * le client (authenticated) ne crée/modifie l'état d'une demande que par RPC : jamais d'INSERT direct.
-- =====================================================================

create table public.price_requests (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  quote_id         uuid not null,
  token_hash       bytea not null unique,
  supplier_name    text not null check (char_length(btrim(supplier_name)) between 1 and 120),
  title            text not null check (char_length(btrim(title)) between 1 and 160),
  note             text check (char_length(note) <= 1000),
  markup_pct       numeric(6,2) not null default 0 check (markup_pct between 0 and 1000),
  auto_apply       boolean not null default false,
  status           text not null default 'open' check (status in ('open', 'submitted', 'applied', 'revoked')),
  expires_at       timestamptz not null,
  submitted_at     timestamptz,
  responder_name   text check (char_length(responder_name) <= 120),
  responder_comment text check (char_length(responder_comment) <= 1000),
  offer_valid_until date,
  applied_at       timestamptz,
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, tenant_id),
  foreign key (quote_id, tenant_id) references public.quotes (id, tenant_id) on delete cascade,
  check ((status in ('submitted', 'applied')) = (submitted_at is not null)),
  check ((status = 'applied') = (applied_at is not null))
);
create index price_requests_quote_idx on public.price_requests (quote_id, created_at desc);
create index price_requests_tenant_idx on public.price_requests (tenant_id, created_at desc);
create trigger trg_touch before update on public.price_requests
  for each row execute function private.touch_updated_at();
create trigger trg_cap before insert on public.price_requests
  for each row execute function private.enforce_row_cap('price_requests', '5000');

create table public.price_request_lines (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null,
  request_id     uuid not null,
  item_id        uuid references public.quote_items(id) on delete set null,
  position       integer not null default 0,
  label          text not null,
  unit           text not null default 'u',
  qty            numeric(12,3) not null default 1,
  supplier_price numeric(14,2) check (supplier_price > 0),
  supplier_note  text check (char_length(supplier_note) <= 300),
  applied        boolean not null default false,
  foreign key (request_id, tenant_id) references public.price_requests (id, tenant_id) on delete cascade
);
create index price_request_lines_req_idx on public.price_request_lines (request_id, position);
create trigger trg_cap before insert on public.price_request_lines
  for each row execute function private.enforce_row_cap('price_request_lines', '300000');

-- Une demande qui n'est plus « ouverte » ne change plus d'intitulé, de fournisseur ni de marge (l'état, lui, bouge par RPC)
create function private.price_requests_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'open' and new.status = old.status
     and (new.supplier_name, new.title, new.note, new.markup_pct, new.auto_apply)
         is distinct from (old.supplier_name, old.title, old.note, old.markup_pct, old.auto_apply) then
    raise exception 'request_frozen' using hint = 'Une demande déjà envoyée ou traitée ne peut plus être modifiée.', errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_price_requests_guard before update on public.price_requests
  for each row execute function private.price_requests_guard();

create function private.price_requests_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() = 1 then
    perform private.write_audit(old.tenant_id, 'price_requests.delete', 'price_requests', old.id::text,
      jsonb_build_object('status', old.status, 'supplier', old.supplier_name));
  end if;
  return null;
end $$;
create trigger trg_price_requests_audit after delete on public.price_requests
  for each row execute function private.price_requests_audit();

-- ---------------------------------------------------------------------
-- RLS et droits (colonne par colonne ; token_hash n'est lisible par personne)
-- ---------------------------------------------------------------------
alter table public.price_requests enable row level security;
alter table public.price_request_lines enable row level security;
create policy price_requests_select on public.price_requests for select to authenticated using (private.is_member(tenant_id));
create policy price_requests_update on public.price_requests for update to authenticated
  using (private.can_write(tenant_id)) with check (private.can_write(tenant_id));
create policy price_requests_delete on public.price_requests for delete to authenticated using (private.can_write(tenant_id));
create policy price_request_lines_select on public.price_request_lines for select to authenticated using (private.is_member(tenant_id));

revoke all on public.price_requests, public.price_request_lines from public, anon, authenticated;
grant select (id, tenant_id, quote_id, supplier_name, title, note, markup_pct, auto_apply, status, expires_at, submitted_at,
              responder_name, responder_comment, offer_valid_until, applied_at, created_by, created_at, updated_at)
  on public.price_requests to authenticated;
grant delete on public.price_requests to authenticated;
grant update (supplier_name, title, note, markup_pct, auto_apply) on public.price_requests to authenticated;
grant select on public.price_request_lines to authenticated;

-- ---------------------------------------------------------------------
-- Création : renvoie le jeton EN CLAIR une seule fois (seule l'empreinte est conservée)
-- ---------------------------------------------------------------------
create function public.create_price_request(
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
   where i.quote_id = q.id and i.id = any (p_items) and i.kind = 'article';
  get diagnostics v_n = row_count;
  if v_n <> (select count(distinct x) from unnest(p_items) x) then
    raise exception 'invalid_items' using hint = 'Une ligne choisie n''existe pas ou n''est pas un article.', errcode = 'P0001';
  end if;

  perform private.write_audit(q.tenant_id, 'price_requests.create', 'price_requests', p_id::text,
    jsonb_build_object('supplier', btrim(p_supplier), 'lines', v_n));
  return v_token;
end $$;

-- Nouveau lien (l'ancien cesse de fonctionner) ; permet aussi de prolonger une demande expirée
create function public.rotate_price_request_token(p_request uuid, p_expires_days integer default null)
returns text language plpgsql security definer set search_path = '' as $$
declare r public.price_requests%rowtype; v_token text;
begin
  select * into r from public.price_requests where id = p_request for update;
  if not found or (select auth.uid()) is null or not private.can_write(r.tenant_id) then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;
  if r.status <> 'open' then
    raise exception 'request_not_open' using hint = 'Seule une demande en attente de réponse a un lien actif.', errcode = 'P0001';
  end if;
  if p_expires_days is not null and p_expires_days not between 1 and 90 then
    raise exception 'invalid_expiry' using errcode = 'P0001';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.price_requests
     set token_hash = sha256(convert_to(v_token, 'UTF8')),
         expires_at = case when p_expires_days is null then expires_at else now() + make_interval(days => p_expires_days) end
   where id = r.id;
  perform private.write_audit(r.tenant_id, 'price_requests.rotate', 'price_requests', r.id::text, '{}'::jsonb);
  return v_token;
end $$;

create function public.revoke_price_request(p_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.price_requests%rowtype;
begin
  select * into r from public.price_requests where id = p_request for update;
  if not found or (select auth.uid()) is null or not private.can_write(r.tenant_id) then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;
  if r.status <> 'open' then
    raise exception 'request_not_open' using hint = 'Seule une demande en attente de réponse peut être révoquée.', errcode = 'P0001';
  end if;
  update public.price_requests set status = 'revoked' where id = r.id;
  perform private.write_audit(r.tenant_id, 'price_requests.revoke', 'price_requests', r.id::text, '{}'::jsonb);
end $$;

-- ---------------------------------------------------------------------
-- Application des prix au devis (interne ; un devis accepté reste verrouillé : quote_locked)
-- ---------------------------------------------------------------------
create function private.rfq_apply(p_request uuid, p_markup numeric)
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.price_requests%rowtype; v_n integer; v_m numeric;
begin
  select * into r from public.price_requests where id = p_request for update;
  v_m := coalesce(p_markup, r.markup_pct);
  if v_m not between 0 and 1000 then raise exception 'invalid_markup' using errcode = 'P0001'; end if;

  update public.quote_items i
     set unit_price = round(l.supplier_price * (1 + v_m / 100), 2), breakdown = null
    from public.price_request_lines l
   where l.request_id = r.id and l.item_id = i.id and i.quote_id = r.quote_id and i.tenant_id = r.tenant_id
     and l.supplier_price is not null;
  get diagnostics v_n = row_count;

  update public.price_request_lines l set applied = true
   where l.request_id = r.id and l.supplier_price is not null and exists (select 1 from public.quote_items i where i.id = l.item_id);
  update public.price_requests set status = 'applied', applied_at = now(), markup_pct = v_m where id = r.id;
  perform private.write_audit(r.tenant_id, 'price_requests.apply', 'price_requests', r.id::text,
    jsonb_build_object('lines', v_n, 'markup_pct', v_m));
  return v_n;
end $$;

create function public.apply_price_request(p_request uuid, p_markup numeric default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.price_requests%rowtype;
begin
  select * into r from public.price_requests where id = p_request for update;
  if not found or (select auth.uid()) is null or not private.can_write(r.tenant_id) then
    raise exception 'request_not_found' using errcode = 'P0001';
  end if;
  if r.status <> 'submitted' then
    raise exception 'request_not_submitted' using hint = 'Les prix ne s''appliquent qu''une fois, après la réponse du fournisseur.', errcode = 'P0001';
  end if;
  return private.rfq_apply(r.id, p_markup);
end $$;

-- ---------------------------------------------------------------------
-- Côté fournisseur (anon) : lecture et réponse, par jeton
-- ---------------------------------------------------------------------
create function private.rfq_find(p_token text)
returns public.price_requests language plpgsql stable security definer set search_path = '' as $$
declare r public.price_requests%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'rfq_not_found' using errcode = 'P0001';
  end if;
  select * into r from public.price_requests where token_hash = sha256(convert_to(p_token, 'UTF8'));
  if not found then raise exception 'rfq_not_found' using errcode = 'P0001'; end if;
  return r;
end $$;

create function public.rfq_get(p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r public.price_requests%rowtype; v_state text; v_company jsonb; v_currency text; v_lines jsonb;
begin
  r := private.rfq_find(p_token);
  v_state := case when r.status in ('submitted', 'applied') then 'submitted'
                  when r.status = 'revoked' then 'revoked'
                  when r.expires_at <= now() then 'expired' else 'open' end;
  select jsonb_build_object('name', coalesce(nullif(p.legal_name, ''), t.name), 'phone', p.phone, 'email', p.email)
    into v_company
    from public.tenants t left join public.company_profiles p on p.tenant_id = t.id where t.id = r.tenant_id;
  if v_state in ('revoked', 'expired') then
    return jsonb_build_object('state', v_state, 'company', v_company);
  end if;
  select q.currency into v_currency from public.quotes q where q.id = r.quote_id;
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'label', l.label, 'unit', l.unit, 'qty', l.qty,
           'price', l.supplier_price, 'note', l.supplier_note) order by l.position), '[]'::jsonb)
    into v_lines from public.price_request_lines l where l.request_id = r.id;
  return jsonb_build_object('state', v_state, 'company', v_company, 'title', r.title, 'supplier', r.supplier_name,
    'note', r.note, 'currency', v_currency, 'expires_at', r.expires_at, 'lines', v_lines,
    'responder_name', r.responder_name, 'responder_comment', r.responder_comment, 'offer_valid_until', r.offer_valid_until);
end $$;

-- p_prices : [{"id": "<ligne>", "price": 12500, "note": "…"}, …] — les lignes sans prix restent vides
create function public.rfq_submit(p_token text, p_prices jsonb, p_name text, p_comment text default null, p_valid_until date default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.price_requests%rowtype; e jsonb; v_id uuid; v_price numeric; v_note text; v_count integer := 0;
begin
  r := private.rfq_find(p_token);
  select * into r from public.price_requests where id = r.id for update;
  if r.status <> 'open' then raise exception 'rfq_closed' using errcode = 'P0001'; end if;
  if r.expires_at <= now() then raise exception 'rfq_expired' using errcode = 'P0001'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if p_comment is not null and char_length(p_comment) > 1000 then raise exception 'invalid_comment' using errcode = 'P0001'; end if;
  if p_valid_until is not null and (p_valid_until < current_date or p_valid_until > current_date + 365) then
    raise exception 'invalid_validity' using errcode = 'P0001';
  end if;
  if p_prices is null or jsonb_typeof(p_prices) <> 'array' or jsonb_array_length(p_prices) > 500 then
    raise exception 'invalid_prices' using errcode = 'P0001';
  end if;

  for e in select * from jsonb_array_elements(p_prices) loop
    if jsonb_typeof(e) <> 'object' or (e ->> 'id') !~ '^[0-9a-f-]{36}$' then raise exception 'invalid_prices' using errcode = 'P0001'; end if;
    v_id := (e ->> 'id')::uuid;
    v_note := nullif(btrim(coalesce(e ->> 'note', '')), '');
    if v_note is not null and char_length(v_note) > 300 then raise exception 'invalid_prices' using errcode = 'P0001'; end if;
    if coalesce(e ->> 'price', '') = '' then
      v_price := null;
    elsif (e ->> 'price') ~ '^[0-9]{1,12}([.][0-9]{1,2})?$' then
      v_price := (e ->> 'price')::numeric;
      if v_price <= 0 then raise exception 'invalid_prices' using errcode = 'P0001'; end if;
    else
      raise exception 'invalid_prices' using errcode = 'P0001';
    end if;
    update public.price_request_lines set supplier_price = v_price, supplier_note = v_note where id = v_id and request_id = r.id;
    if not found then raise exception 'invalid_prices' using errcode = 'P0001'; end if;
    if v_price is not null then v_count := v_count + 1; end if;
  end loop;
  if v_count = 0 then raise exception 'no_price' using hint = 'Indiquez au moins un prix.', errcode = 'P0001'; end if;

  update public.price_requests
     set status = 'submitted', submitted_at = now(), responder_name = btrim(p_name),
         responder_comment = nullif(btrim(coalesce(p_comment, '')), ''), offer_valid_until = p_valid_until
   where id = r.id;
  perform private.write_audit(r.tenant_id, 'price_requests.submit', 'price_requests', r.id::text, jsonb_build_object('prices', v_count));

  -- Application automatique voulue à la création : si elle échoue (devis accepté, par ex.), la réponse reste « reçue »
  if r.auto_apply then
    begin
      perform private.rfq_apply(r.id, null);
    exception when others then
      null;
    end;
  end if;
  return true;
end $$;

revoke all on function public.create_price_request(uuid, uuid, text, text, text, numeric, boolean, integer, uuid[]) from public, anon;
revoke all on function public.rotate_price_request_token(uuid, integer) from public, anon;
revoke all on function public.revoke_price_request(uuid) from public, anon;
revoke all on function public.apply_price_request(uuid, numeric) from public, anon;
revoke all on function public.rfq_get(text) from public;
revoke all on function public.rfq_submit(text, jsonb, text, text, date) from public;
revoke all on function private.rfq_apply(uuid, numeric) from public, anon, authenticated;
revoke all on function private.rfq_find(text) from public, anon, authenticated;
grant execute on function public.create_price_request(uuid, uuid, text, text, text, numeric, boolean, integer, uuid[]) to authenticated;
grant execute on function public.rotate_price_request_token(uuid, integer) to authenticated;
grant execute on function public.revoke_price_request(uuid) to authenticated;
grant execute on function public.apply_price_request(uuid, numeric) to authenticated;
-- Les deux seules fonctions ouvertes à anon (et à un utilisateur connecté qui ouvre le lien d'un fournisseur)
grant execute on function public.rfq_get(text) to anon, authenticated;
grant execute on function public.rfq_submit(text, jsonb, text, text, date) to anon, authenticated;
