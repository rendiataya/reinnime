# NontonAnime

Situs streaming anime (Next.js 15 App Router + Tailwind v4) dengan data hasil scraping dari Samehadaku.

## Fitur
- Cari judul anime, jelajah genre, daftar anime, episode terbaru, Top 10
- Halaman anime (detail, daftar episode, info), halaman nonton (multi-server, prev/next)
- Download per episode & download batch
- Login Google (Auth.js), watchlist, like, komentar, share
- Mode gelap/terang; sidebar di desktop, bottom navigation di mobile

## Menjalankan lokal
```bash
npm install
cp .env.example .env.local   # isi nilainya
npm run dev
```
Tanpa Upstash Redis, watchlist/like/komentar disimpan di memori (hilang saat restart).

## Deploy ke Vercel
1. Push ke GitHub, import di Vercel.
2. Tambah integrasi **Upstash for Redis** (Storage) → env `UPSTASH_REDIS_REST_URL` / `TOKEN` otomatis terisi.
3. Isi `AUTH_SECRET` (`npx auth secret`), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`.
4. Di Google Cloud Console tambahkan redirect URI `https://<domain>/api/auth/callback/google`.

## Memasang tag dari server (termasuk DEV)
Tag DEV menentukan akses Dashboard, jadi hanya bisa dipasang/dilepas lewat perintah ini.
Tampilan & nama tag DEV tetap bisa diedit di Dashboard → Tag.

Isi dulu `.env.local` dengan `KV_REST_API_URL` dan `KV_REST_API_TOKEN`
(Vercel → Storage → database Upstash → **Show secret**), lalu:

```bash
npm run tag -- add someone@gmail.com dev      # jadikan DEV
npm run tag -- remove someone@gmail.com dev   # cabut DEV
npm run tag -- add someone@gmail.com og       # pasang tag kustom (id dari `npm run tag -- tags`)
npm run tag -- user someone@gmail.com         # lihat role & tag
npm run tag -- tags                           # daftar semua tag
```
Email di env `DEV_EMAILS` (Vercel) selalu DEV dan dilindungi dari moderasi.

## Catatan scraper
- Sumber: `SAMEHADAKU_BASE` (default `https://v2.samehadaku.how`). Ganti env ini kalau domainnya pindah.
- Fetch memakai `node:https` (bukan `fetch`) karena Cloudflare di sumber menantang fingerprint `fetch` Node.
  Hasil di-cache dengan `unstable_cache` (5–60 menit) agar cepat dan tidak membebani sumber.
- Jika IP Vercel ikut diblokir Cloudflare, scraping akan gagal di production — pertimbangkan proxy.
