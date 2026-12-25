#!/usr/bin/env bash
set -euo pipefail

# Script update aman setelah git push dari lokal.
# Tidak menimpa .env ataupun ./data/rtrw.db karena keduanya ada di .gitignore.

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "[1/4] Pull perubahan terbaru dari GitHub..."
git pull --ff-only origin main

echo "[2/4] Install dependensi & jalankan test..."
npm ci
npm test

echo "[3/4] Build frontend PWA & bersihkan devDependencies..."
npm run build
npm prune --omit=dev

echo "[4/4] Restart service rtrw-monitor..."
sudo systemctl restart rtrw-monitor
sudo systemctl status rtrw-monitor --no-pager -l
