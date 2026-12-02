-- =====================================================================
--  0004 — Durcissement des droits (moindre privilège, par défaut)
--  Constats de l'audit :
--   1. `private.enforce_row_cap()` (fonction de trigger créée en 0003) était exécutable par `authenticated` :
--      PostgreSQL accorde EXECUTE à PUBLIC par défaut et 0001 n'avait révoqué que les fonctions existant alors.
--      Sans effet exploitable (une fonction de trigger ne s'appelle pas directement) mais contraire au principe.
--   2. Rien n'empêchait qu'une future fonction oubliée soit exécutable par tous : on supprime ce défaut.
-- =====================================================================

revoke all on function private.enforce_row_cap() from public, anon, authenticated;

-- Futures fonctions créées par ce rôle (le rôle de migration) : plus d'EXECUTE implicite pour PUBLIC.
-- Chaque RPC voulue doit être accordée explicitement (`grant execute … to authenticated`) — et testée.
alter default privileges revoke execute on functions from public;
alter default privileges in schema private revoke all on functions from public, anon, authenticated;
alter default privileges in schema private revoke all on tables    from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;

-- Personne ne crée d'objet dans ces schémas depuis l'API
revoke create on schema public  from public, anon, authenticated;
revoke create on schema private from public, anon, authenticated;
