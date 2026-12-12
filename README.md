# Klip — TikTok No-Watermark Downloader (Rust + Vercel)

Website minimalis untuk mengunduh video TikTok tanpa watermark (HD, SD, Audio MP3, dan Foto Slide) dengan backend **Rust Serverless Functions** di **Vercel**.

## Struktur Proyek

```text
.
├── api/
│   ├── resolve.rs     # GET /api/resolve?url=<link_tiktok>
│   └── download.rs    # GET /api/download?url=<cdn_url>&filename=<nama>&type=video|audio|image
├── public/
│   ├── index.html     # Halaman utama minimalis
│   ├── styles.css     # Desain dark-minimalist responsif
│   └── app.js         # Logika paste, preview, unduh, dan riwayat lokal
├── Cargo.toml         # Konfigurasi dependensi & binary target Rust (vercel_runtime v2)
└── vercel.json        # Konfigurasi durasi & header Vercel
```

## Fitur

- **Tanpa Watermark (HD & SD)** serta unduhan **Audio MP3** dan **Foto Slide**.
- **Backend Rust Native di Vercel** (`vercel_runtime` v2) dengan kompilasi release (`LTO` & `opt-level = 3`).
- **Smart Download Proxy**: file media berukuran kecil dikirim langsung sebagai `attachment`, sedangkan file HD besar (> 4.2 MB) otomatis diarahkan ke CDN agar tidak terkena batas payload fungsi serverless Vercel.
- **Keamanan Domain**: `/api/download` memvalidasi host CDN TikTok/TikWM agar tidak dapat disalahgunakan sebagai open proxy.
- **UI Minimalis**: tombol tempel 1-klik, pratinjau video langsung di kartu hasil, dan riwayat lokal (`localStorage`).

## Cara Deploy ke Vercel

### Opsi 1: Lewat GitHub (Paling Mudah — Tanpa Install Rust di Lokal)
1. Push folder ini ke repository GitHub kamu.
2. Buka [vercel.com/new](https://vercel.com/new) dan pilih repository tersebut.
3. Klik **Deploy** — Vercel otomatis mendeteksi `Cargo.toml`, mengompilasi `api/resolve.rs` dan `api/download.rs`, serta menyajikan folder `public/`.

### Opsi 2: Lewat Vercel CLI
1. Install [Rust](https://rustup.rs/) dan [Vercel CLI](https://vercel.com/docs/cli):
   ```bash
   npm i -g vercel
   ```
2. Jalankan pengembangan lokal:
   ```bash
   vercel dev
   ```
3. Deploy ke produksi:
   ```bash
   vercel --prod
   ```
