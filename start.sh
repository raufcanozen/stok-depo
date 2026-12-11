#!/usr/bin/env bash
# Uygulamanın tamamını (veritabanı + API + web) Docker'da tek komutla başlatır.
# Kullanım (proje kök dizininde): ./start.sh
# Gereken tek şey Docker (Compose eklentisiyle). Node.js veya PostgreSQL kurmak gerekmez.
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
  printf 'POSTGRES_PASSWORD=%s\nJWT_ACCESS_SECRET=%s\nWEB_PORT=%s\n' \
    "$(secret)" "$(secret)" "${WEB_PORT:-8080}" > .env.prod
  echo ".env.prod oluşturuldu (rastgele şifrelerle)."
  first_run=true
fi

compose=(docker compose -f docker-compose.prod.yml --env-file .env.prod)

# İmajları derle, başlat ve API sağlıklı olana kadar bekle
"${compose[@]}" up -d --build --wait

# İlk kurulumda örnek verileri ve test kullanıcılarını yükle
if [ "$first_run" = true ]; then
  "${compose[@]}" run --rm migrate npx prisma db seed
fi

port=$(grep '^WEB_PORT=' .env.prod | cut -d= -f2)
echo
echo "Uygulama hazır:  http://localhost:${port:-8080}"
echo "Swagger:         http://localhost:${port:-8080}/api/docs"
echo "Durdurmak için:  docker compose -f docker-compose.prod.yml --env-file .env.prod down"