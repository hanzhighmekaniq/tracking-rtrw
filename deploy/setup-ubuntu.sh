#!/usr/bin/env bash
set -euo pipefail

# ==============================================================
# Auto-Installer Monitor RTRW untuk Ubuntu Server (22.04 / 24.04)
# Jalankan dari dalam folder proyek:
#   sudo bash deploy/setup-ubuntu.sh monitorwifi.domainkamu.com PasswordAdmin123
# ==============================================================

DOMAIN="${1:-}"
ADMIN_PASS="${2:-}"
ADMIN_USER="${3:-admin}"

if [ -z "$DOMAIN" ] || [ -z "$ADMIN_PASS" ]; then
  echo "Cara pakai:"
  echo "  sudo bash deploy/setup-ubuntu.sh <subdomain> <password-admin> [username-admin]"
  echo "Contoh:"
  echo "  sudo bash deploy/setup-ubuntu.sh monitorwifi.desa.my.id Rahasia123!"
  exit 1
fi

if [ "$EUID" -ne 0 ]; then
  echo "Jalankan script ini dengan sudo: sudo bash deploy/setup-ubuntu.sh ..."
  exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "[1/6] Memeriksa Node.js v22+..."
NEED_NODE=0
if ! command -v node >/dev/null 2>&1; then
  NEED_NODE=1
else
  NODE_MAJOR="$(node -v | sed 's/v//' | cut -d. -f1)"
  if [ "$NODE_MAJOR" -lt 22 ]; then
    NEED_NODE=1
  fi
fi

if [ "$NEED_NODE" -eq 1 ]; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg openssl
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "[2/6] Memeriksa Caddy (Web Server + HTTPS Otomatis)..."
if ! command -v caddy >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

echo "[3/6] Menyiapkan .env..."
if [ -f .env ]; then
  echo "File .env sudah ada, membaca ROUTER_TOKEN yang ada..."
  ROUTER_TOKEN="$(grep -E '^ROUTER_TOKEN=' .env | cut -d= -f2- || true)"
fi

if [ ! -f .env ] || [ -z "${ROUTER_TOKEN:-}" ]; then
  SESSION_SECRET="$(openssl rand -hex 32)"
  ROUTER_TOKEN="$(openssl rand -hex 20)"
  cat > .env <<EOF
PORT=3000
NODE_ENV=production
DB_PATH=./data/rtrw.db
SESSION_SECRET=${SESSION_SECRET}
ROUTER_TOKEN=${ROUTER_TOKEN}
ADMIN_USERNAME=${ADMIN_USER}
ADMIN_PASSWORD=${ADMIN_PASS}
ROUTER_STALE_SECONDS=150
COOKIE_SECURE=true
EOF
  chmod 600 .env
fi

echo "[4/6] Install dependensi & build frontend PWA..."
npm ci
npm run build
npm prune --omit=dev

echo "[5/6] Memasang systemd service (rtrw-monitor)..."
NODE_BIN="$(command -v node)"
cat > /etc/systemd/system/rtrw-monitor.service <<EOF
[Unit]
Description=Monitor RTRW (MikroTik PPPoE PWA Dashboard)
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN} ${APP_DIR}/server/index.js
Restart=always
RestartSec=3
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now rtrw-monitor
systemctl restart rtrw-monitor

echo "[6/6] Mengatur Caddy HTTPS untuk ${DOMAIN}..."
cat > /etc/caddy/Caddyfile <<EOF
${DOMAIN} {
    encode gzip zstd
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1
    }
}
EOF

systemctl reload caddy

echo ""
echo "=================================================================="
echo "SELESAI! Website aktif di: https://${DOMAIN}"
echo "Login Admin: ${ADMIN_USER} / (password yang Anda masukkan)"
echo "=================================================================="
echo ""
echo "SEKARANG COPY SEMUA TEKS DI BAWAH INI -> PASTE DI WINBOX (NEW TERMINAL):"
echo "------------------------------------------------------------------"
node "${APP_DIR}/server/print-mikrotik.js" "https://${DOMAIN}" "${ROUTER_TOKEN}"
echo "------------------------------------------------------------------"
