#!/usr/bin/env bash
set -euo pipefail
# Standalone PostgreSQL backup script for pavel-lab (requires DATABASE_URL env var)
# Usage: DATABASE_URL="postgresql://..." ./scripts/backup/export_pavel.sh [backup_dir]
OUT_DIR="${1:-backups/$(date +%Y-%m-%d_%H%M%S)}"
mkdir -p "$OUT_DIR"
pg_dump "$DATABASE_URL" --schema=pavel --format=plain --no-owner --no-privileges > "$OUT_DIR/pavel_full.sql"
gzip -9 -k "$OUT_DIR/pavel_full.sql"
(cd "$OUT_DIR" && sha256sum pavel_full.sql pavel_full.sql.gz > SHA256SUMS.txt)
echo "Backup saved to $OUT_DIR"
