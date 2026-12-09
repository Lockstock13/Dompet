# dompet. 💸

![CI](https://github.com/Lockstock13/Dompet/actions/workflows/ci.yml/badge.svg)
![PWA](https://img.shields.io/badge/PWA-installable-6366f1)
![Offline-first](https://img.shields.io/badge/offline--first-localStorage-22c55e)

Personal finance tracker **local-first** untuk pemakaian pribadi — tanpa akun,
tanpa server, tanpa backend. Semua data tinggal di browser kamu.

Framework-nya **Y = C + I + S**:

| Simbol | Arti |
| --- | --- |
| **Y** | Pemasukan (gaji, freelance, bonus, transfer masuk, lainnya) |
| **C** | Konsumsi — pengeluaran sehari-hari (makan, transport, belanja, dst.) |
| **I** | Investasi (tabungan investasi rutin, hasil investasi masuk ke Y) |
| **S** | Tabungan (darurat & tujuan) |

> **Saldo Bersih = Y − C** (S + I dipisahkan, bukan dianggap "uang hilang").

🌐 **Live:** https://dompet-rust.vercel.app

---

## ✨ Fitur

### 💬 Catat AI
- Chat natural language: ketik *"makan siang 45rb"* atau *"kemarin kopi 25rb dan parkir 5rb"* — AI memecahnya jadi transaksi.
- **Dua mesin parse**: Gemini AI (kalau API key terpasang) dengan fallback otomatis ke parser lokal offline yang tetap jalan tanpa key/internet.
- Tanya keuangan secara conversational: *"bulan ini boros di mana?"*, *"aman nggak jajan 200rb?"* — dijawab dari data bulan berjalan.
- Input suara (Web Speech API, `id-ID`) di browser yang mendukung; tombol mic disembunyikan otomatis jika tidak didukung (mis. Safari iOS).
- Chip **📋 Tempel** untuk menempel teks dari clipboard, chip contoh cepat, quick-switch kategori, deteksi anomali dengan konfirmasi, dan Undo.

### 📊 Dashboard
- Health Score (% pemasukan yang berhasil disisihkan ke S+I), target bisa diatur.
- Budget konsumsi (C) per bulan dengan indikator sisa & persen terpakai.
- Konsistensi 3 bulan terakhir dan diagram alokasi (SVG manual, tanpa library chart).
- Data contoh 3 bulan untuk mencoba, bisa dihapus sekali klik (dengan Undo).

### 📋 Riwayat & Form Manual
- Search, filter periode/tipe/kategori.
- Form manual dengan pemisah ribuan otomatis, chip nominal cepat, dan pemilihan kategori 1-tap.
- Duplikasi transaksi ke hari ini, edit, hapus dengan Undo.

### 💾 Data, Backup & Privasi
- **100% lokal** di `localStorage`. Tidak ada server, tidak ada tracking.
- Backup/Restore **JSON v2** (transaksi + budget bulanan + pengaturan), termasuk mode gabung tanpa duplikat.
- Export CSV per bulan / semua (dengan escaping anti formula-injection), impor CSV, dan laporan bulanan (Print → Save as PDF).
- Sensor nominal (Privacy Mode), termasuk opsi otomatis aktif setiap aplikasi dibuka.
- Pengingat backup kalau sudah 14+ hari belum backup, dan banner peringatan eksplisit kalau penyimpanan browser penuh (data tidak pernah hilang diam-diam).

### 📱 PWA
- Installable di Android & iPhone (Add to Home Screen), offline-ready.
- Update prompt via service worker, shortcut **Catat AI / Dashboard** dari icon aplikasi.
- Aman notch/status bar iPhone (`safe-area-inset`) dan tanpa auto-zoom iOS saat fokus input.

---

## 🚀 Quick Start

```bash
npm install
npm run dev
```

Lalu buka URL yang ditampilkan Vite. Aplikasi langsung bisa dipakai **tanpa API key** — parser lokal offline aktif secara default.

Contoh prompt:

```
makan siang 45rb
kemarin kopi 25rb dan parkir 5rb
gaji 8jt
nabung darurat 1jt
bulan ini boros di mana?
```

### Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Dev server lokal (Vite) |
| `npm run build` | Build production ke `dist/` |
| `npm run preview` | Preview hasil build |
| `npm run lint` | ESLint (flat config) |
| `npm test` | Unit test (Node test runner, 28 test) |

Butuh **Node ≥ 18** (CI memakai Node 22).

---

## 🤖 AI (Gemini) — Opsional

Tanpa API key pun aplikasi tetap berfungsi penuh lewat parser lokal. API key hanya membuat parsing dan Q&A lebih pintar.

1. Buat key di [Google AI Studio](https://aistudio.google.com).
2. ⚠️ **Penting:** di halaman API Keys klik **Add restrictions → Restrict to Gemini API only**.
   Key baru dari Google adalah *auth key*, dan key lama berstatus **Unrestricted** sekarang ditolak (403 `API_KEY_UNRESTRICTED`). Pesan error di aplikasi akan menjelaskan ini kalau terjadi.
3. Di aplikasi: **Pengaturan → tempel key → Simpan Key → Uji Koneksi**.

Model yang tersedia (di Pengaturan):

| Model | Keterangan |
| --- | --- |
| `gemini-3.5-flash-lite` ⭐ | Default — cepat, hemat kuota free tier |
| `gemini-3.8-flash` | Lebih pintar untuk parsing/Q&A kompleks |

Perilaku ketahanan (di `src/services/geminiClient.js`):

- Timeout 25 detik per request — tidak ada lagi tombol "Menguji..." yang berputar selamanya.
- Retry 1x dengan backoff untuk error sementara (429/5xx/network).
- **Fallback otomatis** ke `gemini-3.5-flash-lite` kalau model terpilih sudah tidak ada (404).
- `responseJsonSchema` memastikan output transaksi selalu JSON valid; kalau revisi API menolak field schema, request diulang tanpa schema.
- Model lama yang sudah shutdown (`gemini-2.0-flash`, `gemini-2.5-flash`, dst.) otomatis dimigrasi ke default saat aplikasi dimuat.
- Hasil uji koneksi terakhir (berhasil/gagal, waktu, model, detail error yang bisa di-copy) tersimpan di Pengaturan.

> API key hanya dikirim lewat header HTTPS langsung ke Google, tidak pernah disimpan di server mana pun (aplikasi ini memang tidak punya server).

---

## 🗃️ Struktur Project

```
dompet/
├── .github/workflows/ci.yml   # CI: lint + test + build
├── public/
│   ├── manifest.webmanifest   # PWA manifest + shortcuts
│   └── sw.js                  # Service worker (cache: dompet-pwa-v6)
├── src/
│   ├── App.jsx                # Shell aplikasi & tab routing
│   ├── main.jsx
│   ├── components/            # BottomNav, Charts, Toast, Modal, Icons, ...
│   ├── constants/             # Kategori, storage keys, model Gemini
│   ├── hooks/                 # useTransactions, useSettings, useBudget,
│   │                          # useToast, useDialogFocus, useStorageHealth, ...
│   ├── screens/               # ChatTab, DashboardTab, TransactionsTab,
│   │                          # FormTab, SettingsTab, Onboarding, Splash
│   ├── services/
│   │   ├── geminiClient.js    # Client Gemini: timeout/retry/fallback/schema
│   │   ├── geminiParser.js    # Prompt + sanitasi payload AI
│   │   ├── chatAssistant.js   # Q&A keuangan (Gemini + lokal)
│   │   ├── localParser.js     # Parser offline (slang Indonesia)
│   │   └── storage.js         # Layer localStorage + sanitasi data
│   ├── styles/app.css
│   └── utils/                 # date, finance, format, export, id
└── tests/                     # dompet.test.js, geminiClient.test.js
```

**Prinsip arsitektur:**

- **Local-first selalu menang.** Gemini adalah akselerator, bukan ketergantungan: setiap jalur AI punya fallback lokal.
- Data dari storage maupun AI selalu disanitasi sebelum masuk state (`VALID_TX_TYPES`, normalisasi kategori berdasar tipe, dedupe ID, guard tanggal).
- Tidak ada router/state-library/chart-library — React + Vite saja, bundle final ± 88 kB gzip.

---

## 📦 Deploy

### Vercel (yang dipakai sekarang)

1. Push ke GitHub.
2. Connect repo di [vercel.com](https://vercel.com) — framework terdeteksi otomatis (Vite).
3. Deploy otomatis pada setiap push ke `main`.

Catatan: naikkan konstanta `CACHE` di `public/sw.js` setiap merilis perubahan frontend agar PWA pengguna tidak terjebak cache lama.

### CI

GitHub Actions (`.github/workflows/ci.yml`) menjalankan `lint → test → build` pada setiap push & pull request ke `main` (Node 22, `npm ci`).

---

## 🔧 Troubleshooting

| Gejala | Penyebab & solusi |
| --- | --- |
| Uji koneksi gagal: `API_KEY_UNRESTRICTED` | Key masih Unrestricted. AI Studio → API Keys → **Add restrictions → Restrict to Gemini API only**, atau buat key baru. |
| `API key not valid` / kedaluwarsa | Buat key baru di AI Studio, simpan ulang di Pengaturan. |
| `404` model not found | Model sudah dipensiunkan Google. Pilih `gemini-3.5-flash-lite` di Pengaturan (fallback otomatis juga akan menanganinya). |
| `429` / quota exceeded | Kuota free tier tercapai — tunggu sebentar atau ganti model. |
| Request timeout / `Failed to fetch` | Cek koneksi; VPN/adblock kadang memblokir host Google. Aplikasi otomatis beralih ke parser lokal. |
| Banner "Penyimpanan browser penuh" | Kuota localStorage habis. Unduh backup JSON, lalu hapus data lama — perubahan terbaru memang belum tersimpan sampai kamu membereskannya. |
| Tampilan kepotong di iPhone | Pastikan PWA versi terbaru (tutup penuh lalu buka lagi). Safe-area atas sudah ditangani; input di perangkat sentuh memakai 16px agar tidak auto-zoom. |
| Mikrofon tidak muncul di Safari iOS | Normal — Web Speech API tidak tersedia di Safari iOS, tombol mic otomatis disembunyikan. Gunakan ketik/tempel. |

---

## 📝 Lisensi

Proyek personal — belum ada file lisensi. Boleh dipakai sebagai referensi; silakan hubungi pemilik repo untuk penggunaan lain.
