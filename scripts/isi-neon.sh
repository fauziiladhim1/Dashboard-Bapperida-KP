#!/usr/bin/env bash
# Salin database lokal (docker compose, service db) ke Neon untuk deploy uji Render (docs/DEPLOY.md §9).
# Pakai: NEON_DATABASE_URL="<connection string direct Neon>" npm run deploy:db
# Database tujuan harus kosong: --exit-on-error menghentikan restore bila tabel sudah ada, jadi data Neon tidak tertimpa.
set -euo pipefail
: "${NEON_DATABASE_URL:?isi NEON_DATABASE_URL dengan connection string Neon (direct, bukan -pooler)}"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl' \
  | docker run --rm -i postgis/postgis:17-3.5-alpine pg_restore --no-owner --no-acl --exit-on-error -d "$NEON_DATABASE_URL"
echo "Selesai: database lokal tersalin ke Neon."
