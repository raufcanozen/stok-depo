#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! docker compose version > /dev/null 2>&1; then
  echo "Docker Compose bulunamadı. Önce Docker'ı kurun: https://docs.docker.com/get-docker/" >&2
  exit 1
fi
if ! docker info > /dev/null 2>&1; then
  echo "Docker çalışmıyor ya da bu kullanıcının Docker'a erişim izni yok." >&2
  exit 1
fi

# İlk çalıştırmada gizli değerleri rastgele üret (.env.prod git'e girmez)
first_run=false
if [ ! -f .env.prod ]; then
  secret() { head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
  printf 'POSTGRES_PASSWORD=%s\nJWT_ACCESS_SECRET=%s\nWEB_PORT=%s\nWEB_HTTPS_PORT=%s\n' \
    "$(secret)" "$(secret)" "${WEB_PORT:-8080}" "${WEB_HTTPS_PORT:-8443}" > .env.prod
  echo ".env.prod oluşturuldu (rastgele şifrelerle)."
  first_run=true
fi

./scripts/generate-cert.sh

compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)

"${compose[@]}" up -d --build --wait

if [ "$first_run" = true ]; then
  "${compose[@]}" run --rm migrate npx prisma db seed
fi

https_port=$(grep '^WEB_HTTPS_PORT=' .env.prod | cut -d= -f2 || true)
echo
echo "Uygulama hazır:  https://localhost:${https_port:-8443}"
echo "Swagger:         https://localhost:${https_port:-8443}/api/docs"
echo "Durdurmak için:  docker compose -f docker-compose.prod.yml --env-file .env.prod down"