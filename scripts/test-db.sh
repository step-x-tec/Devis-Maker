#!/usr/bin/env bash
# Crée une base jetable, applique les stubs Supabase + toutes les migrations, puis lance les tests SQL.
# Usage : PGHOST=localhost PGUSER=postgres PGPASSWORD=... bash scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DB="devispro_test_$$"
psql -v ON_ERROR_STOP=1 -q -d postgres -c "create database ${DB}"
trap 'psql -q -d postgres -c "drop database if exists ${DB}" >/dev/null' EXIT

run() { psql -v ON_ERROR_STOP=1 -q -d "${DB}" "$@"; }

run -f supabase/tests/00_supabase_stubs.sql
for f in supabase/migrations/*.sql; do
  echo "→ ${f}"
  run --single-transaction -f "${f}"
done

# \ir (include relatif) résout depuis le dossier du fichier de test
cd supabase/tests
for t in security_regression admin_rpc catalog_translation_ai templates_labor projects company_profile labor_lines invoices receive_payment client_supplied metre destructive_guards site_journal project_image progress_custom sections proformas price_requests amendments security_baseline; do
  echo "=== ${t} ==="
  psql -v ON_ERROR_STOP=1 -q -d "${DB}" -f "${t}.sql" 2>&1 | grep -E "PASS|FAIL|TESTS|ERROR"
done
