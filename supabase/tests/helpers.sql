-- Helpers de test partagés (inclus avec \ir dans chaque fichier de test, à l'intérieur de la transaction)
create schema test;
grant usage on schema test to public;
-- Depuis 0004, les nouvelles fonctions ne sont plus exécutables par PUBLIC par défaut : les helpers de test, eux, doivent l'être.
alter default privileges in schema test grant execute on functions to public;

create function test.ok(cond boolean, name text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'PASS  %', name;
end $$;

-- La requête DOIT échouer (et le message doit contenir `expect` si fourni)
create function test.throws(sql text, name text, expect text default null) returns void language plpgsql as $$
declare v_err text; v_failed boolean := false;
begin
  begin execute sql;
  exception when others then v_failed := true; v_err := sqlerrm; end;
  if not v_failed then raise exception 'FAIL (aucune erreur): %', name; end if;
  if expect is not null and v_err not ilike '%' || expect || '%' then
    raise exception 'FAIL (mauvaise erreur): % -> %', name, v_err;
  end if;
  raise notice 'PASS  % [%]', name, left(v_err, 70);
end $$;

-- La requête DOIT toucher exactement n lignes (UPDATE/DELETE filtrés par RLS => 0)
create function test.affects(sql text, n integer, name text) returns void language plpgsql as $$
declare v integer;
begin
  execute sql; get diagnostics v = row_count;
  if v <> n then raise exception 'FAIL: % (attendu %, obtenu %)', name, n, v; end if;
  raise notice 'PASS  %', name;
end $$;

create function test.login(u uuid, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', u, 'role', 'authenticated', 'aal', aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function test.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;

