#!/usr/bin/env bash
# Runs the database tests against a throwaway local Postgres (15 or newer).
# Usage: PGHOST=/tmp PGPORT=54329 PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=edumarket_test_$$
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/supabase_shim.sql
for f in migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f seed.sql
psql -v ON_ERROR_STOP=1 -d "$DB" -f tests/database.test.sql 2>&1 | sed -n 's/^psql:[^ ]* NOTICE:  //p; /PASSED/p; /ERROR/p'
