# Monitor RTRW

Dashboard **PWA Mobile-First** untuk memantau pelanggan PPPoE yang **Offline / Online secara real-time** serta kesehatan router MikroTik (CPU, RAM bebas, Uptime, Versi RouterOS) langsung dari HP.

Dirancang untuk **RouterOS v6.49.23** (atau v7) dengan pola push `/tool fetch` ke server Ubuntu VPS — tanpa memerlukan IP Public di MikroTik dan sudah disiapkan kolom ODP + koordinat GPS untuk fitur pemetaan tahap berikutnya.

---

## Persyaratan

- **Node.js v22 LTS atau lebih baru** (menggunakan `node:sqlite` bawaan, tanpa perlu kompilasi native C++)
- **MikroTik RouterOS v6.49+** (atau v7) dengan akses internet keluar

---

## Menjalankan di Lokal (Pengembangan)

1. Salin `.env.example` menjadi `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Install dependensi dan jalankan:
   ```powershell
   npm install
   npm run build
   npm start
   ```
   Atau mode development (live reload backend + frontend):
   ```powershell
   npm run dev
   ```
3. Buka `http://localhost:3000` (atau `http://localhost:5173` saat `npm run dev`), lalu login menggunakan `ADMIN_USERNAME` dan `ADMIN_PASSWORD` dari `.env`.

---

## Pasang Script di MikroTik (RouterOS 6.49.23)

Script lama Telegram (`NOTIF-WINBOX`) **tetap bisa dibiarkan aktif** sebagai cadangan.

1. Buka folder `mikrotik/`:
   - `mikrotik/ppp-on-up.rsc` → tempel ke **PPP → Profiles → (profil pelanggan Anda) → Scripts → On Up**
   - `mikrotik/ppp-on-down.rsc` → tempel ke **PPP → Profiles → (profil pelanggan Anda) → Scripts → On Down**
   - `mikrotik/sync-scheduler.rsc` → buat di **System → Scripts** (nama: `sync-monitor-rtrw`), lalu buat **System → Scheduler** dengan interval `00:01:00` yang menjalankan `/system script run sync-monitor-rtrw`.
2. Pastikan Anda mengganti `monitorwifi.DOMAIN_ANDA` dan `TOKEN_RAHASIA_ANDA` sesuai nilai `ROUTER_TOKEN` di `.env` server Ubuntu.

---

## Cara Cepat (Copy-Paste 1x di Ubuntu + 1x di MikroTik)

1. Arahkan DNS **A Record** `monitorwifi.<domain>` ke IP VPS Ubuntu Anda.
2. Upload folder proyek ini ke VPS (misal `/opt/monitor-rtrw`), lalu jalankan **1 perintah** di terminal Ubuntu:
   ```bash
   sudo bash deploy/setup-ubuntu.sh monitorwifi.DOMAIN_ANDA PasswordAdminKuat
   ```
   Script ini otomatis memasang Node.js v22, Caddy (HTTPS otomatis), `.env` + token acak, build PWA, menyalakan `systemd`, lalu **mencetak script MikroTik yang sudah terisi domain & token**.
3. Copy script MikroTik yang muncul di terminal Ubuntu tersebut, lalu paste **1x** di **Winbox → New Terminal**. Selesai!

*(Jika ingin menghasilkan script MikroTik manual kapan saja: `npm run mikrotik-script -- monitorwifi.DOMAIN_ANDA TOKEN_ANDA`)*

---

## Deploy Manual ke Ubuntu VPS (`monitorwifi.<domain>`)

1. Arahkan DNS **A Record** `monitorwifi.<domain>` ke IP Public VPS Ubuntu Anda.
2. Di VPS Ubuntu (pastikan Node.js v22+ dan Caddy sudah terpasang):
   ```bash
   sudo mkdir -p /opt/monitor-rtrw
   # upload / git clone repo ke /opt/monitor-rtrw
   cd /opt/monitor-rtrw
   cp .env.example .env
   nano .env   # Isi SESSION_SECRET, ROUTER_TOKEN, ADMIN_PASSWORD, COOKIE_SECURE=true
   npm ci --omit=dev
   npm run build
   ```
3. Pasang service systemd & Caddy:
   ```bash
   sudo cp deploy/rtrw-monitor.service /etc/systemd/system/rtrw-monitor.service
   sudo systemctl enable --now rtrw-monitor

   # Tambahkan isi deploy/Caddyfile ke /etc/caddy/Caddyfile (ganti domain asli Anda)
   sudo systemctl reload caddy
   ```
4. Buka `https://monitorwifi.<domain>` di Chrome (Android) atau Safari (iOS), lalu pilih **Add to Home Screen / Install App** untuk memasangnya sebagai aplikasi PWA.

---

## Pengujian

```powershell
npm test
```
