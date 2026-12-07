set -euo pipefail

compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)
mkdir -p backups
file="backups/stok_depo_$(date +%Y%m%d_%H%M%S).dump"

# Yarım kalan yedek dosyası bırakma
trap 'rm -f "$file.part"' EXIT
"${compose[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$file.part"
mv "$file.part" "$file"
echo "Yedek alındı: $file ($(du -h "$file" | cut -f1))"

ls -1t backups/stok_depo_*.dump | tail -n +8 | xargs -r rm --