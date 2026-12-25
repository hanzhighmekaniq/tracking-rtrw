# Instruksi Deploy Server untuk AI (`agy`) di Ubuntu VPS

File ini berisi panduan langkah-demi-langkah untuk dijalankan oleh AI (`agy`) langsung di server Ubuntu VPS setelah repository di-clone.

> **PERINGATAN PENTING:** Server ini kemungkinan sudah menjalankan aplikasi/website lain (misalnya `satukasir`). **Jangan** menimpa konfigurasi reverse proxy utama, port yang sedang dipakai aplikasi lain, atau service yang sudah berjalan.

---

## Langkah yang Harus Dikerjakan AI di Server

1. **Audit Lingkungan Server (Wajib sebelum ubah apa pun)**
   - Cek Node.js (`node -v`, butuh v22+ karena memakai `node:sqlite` bawaan). Jika belum ada atau < v22, install Node.js 22 LTS tanpa mengganggu service lain.
   - Cek port yang sedang aktif: `ss -tulpn | grep -E ':(80|443|3000|3001|3002)\b'`.
   - Cek reverse proxy yang sudah terpasang di server: `systemctl status nginx caddy apache2 --no-pager`.
   - Jika port `3000` sudah dipakai aplikasi lain, pilih port kosong berikutnya (misalnya `3001` atau `3002`) untuk `PORT` di `.env`.

2. **Tanyakan / Konfirmasi ke User (jika belum diberikan di prompt awal)**
   - Nama subdomain lengkap (contoh: `monitorwifi.domainkamu.com`) dan pastikan DNS A Record sudah mengarah ke IP VPS ini.
   - Password admin awal untuk login dashboard (`ADMIN_PASSWORD`).

3. **Siapkan `.env` Produksi & Build Aplikasi**
   - Salin `.env.example` menjadi `.env`.
   - Isi:
     - `PORT=<port_kosong>`
     - `NODE_ENV=production`
     - `DB_PATH=./data/rtrw.db`
     - `SESSION_SECRET=$(openssl rand -hex 32)`
     - `ROUTER_TOKEN=$(openssl rand -hex 20)`
     - `ADMIN_USERNAME=admin`
     - `ADMIN_PASSWORD=<password_dari_user>`
     - `COOKIE_SECURE=true`
   - Jalankan:
     ```bash
     npm ci
     npm test
     npm run build
     npm prune --omit=dev
     ```

4. **Pasang Service `systemd` (`rtrw-monitor`)**
   - Buat `/etc/systemd/system/rtrw-monitor.service` yang menunjuk ke `WorkingDirectory` folder repo ini dan `ExecStart=$(command -v node) <APP_DIR>/server/index.js`.
   - Aktifkan: `systemctl daemon-reload && systemctl enable --now rtrw-monitor`.
   - Verifikasi lokal di server: `curl -fsS http://127.0.0.1:<PORT>/api/health`.

5. **Konfigurasi Reverse Proxy + HTTPS (Tanpa Mengganggu Site Lain)**
   - **Jika server memakai Cloudflare Tunnel (`cloudflared`)** *(Disarankan bila Tunnel sudah aktif)*:
     - Tidak perlu membuka port `443` atau memasang Certbot di VPS.
     - Di dashboard Cloudflare Zero Trust, arahkan Public Hostname `monitorwifi.<domain>` langsung ke `http://127.0.0.1:<PORT>` (atau lewat Nginx `:80` dengan `deploy/nginx-monitorwifi.conf`).
     - Pastikan di Cloudflare **Minimum TLS Version = TLS 1.2** (agar `/tool fetch` RouterOS v6.49+ kompatibel) dan buat WAF Skip rule untuk path `/api/mikrotik/*` agar `/tool fetch` tidak terkena Bot Fight Mode/challenge.
   - **Jika server memakai Nginx tanpa Cloudflare Tunnel**:
     - Gunakan template `deploy/nginx-monitorwifi.conf` sebagai site baru di `/etc/nginx/sites-available/monitorwifi.conf` (ganti domain dan port sesuai `.env`), buat symlink ke `/etc/nginx/sites-enabled/`, pastikan `proxy_buffering off;` aktif pada `/api/events/stream` agar SSE real-time lancar.
     - Jalankan `nginx -t && systemctl reload nginx`.
     - Pasang SSL dengan `certbot --nginx -d <DOMAIN>` (jika certbot tersedia; jika belum ada, install `certbot python3-certbot-nginx`).
   - **Jika server memakai Caddy**:
     - Tambahkan blok baru (append, jangan timpa site lain) di `/etc/caddy/Caddyfile` memakai format `deploy/Caddyfile` (ganti domain dan port), lalu `caddy validate --config /etc/caddy/Caddyfile && systemctl reload caddy`.

6. **Verifikasi Akhir & Cetak Script MikroTik**
   - Uji endpoint publik: `curl -fsS https://<DOMAIN>/api/health`.
   - Jalankan perintah berikut untuk mencetak script installer MikroTik yang sudah terisi domain & `ROUTER_TOKEN` produksi:
     ```bash
     node server/print-mikrotik.js https://<DOMAIN> <ROUTER_TOKEN>
     ```
   - Tampilkan hasil blok `{ ... }` tersebut kepada user agar tinggal di-copy & paste 1x di **Winbox → New Terminal**.
