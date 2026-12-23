#!/usr/bin/env bash 
set -euo pipefail
cd "$(dirname "$0")/.."

crt=certs/server.crt
key=certs/server.key

if [ -f "$crt" ] && [ -f "$key" ] && [ "${1:-}" != "--force" ]; then
  echo "Sertifika zaten var: $crt"
  exit 0
fi
if ! command -v openssl > /dev/null 2>&1; then
  echo "openssl bulunamadı. Ubuntu'da kurmak için: sudo apt install openssl" >&2
  exit 1
fi

mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 825 \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -addext "keyUsage=digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth" \
  -keyout "$key" -out "$crt" 2> /dev/null
chmod 600 "$key"
echo "Sertifika oluşturuldu: $crt (825 gün geçerli)"