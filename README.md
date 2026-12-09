# dompet. 💸

Personal finance tracker dengan framework **Y = C + I + S**

## Features
- 💬 Chat input natural language (AI powered via Gemini, plus fallback local parser & batch multi-transaksi)
- 📊 Dashboard interaktif dengan health score, konsistensi 3 bulan, budget konsumsi (C) bulanan, dan SVG chart ringan
- ✏️ Form input manual dengan pemisah ribuan, quick amount chips, & pemilihan kategori 1-tap
- 📋 Riwayat transaksi dengan search, filter periode/tipe/kategori, serta Undo saat hapus
- 📥 Export CSV (per bulan / semua) & Backup/Restore JSON (termasuk budget bulanan)
- 🖨️ Laporan bulanan (Print / Save as PDF)
- 📱 Installable PWA dengan update prompt & offline support
- ⚙️ Settings API key (tes koneksi) & target health score per user

## Setup

```bash
npm install
npm run dev
```

## Test, Lint & Build

```bash
npm run lint
npm test
npm run build
```

CI menjalankan ketiganya lewat GitHub Actions di `.github/workflows/ci.yml`.

## Deploy ke Vercel
1. Push ke GitHub
2. Connect repo di vercel.com
3. Deploy otomatis!

## AI Parsing
Pakai Gemini API (ada free tier; limit mengikuti quota Google AI Studio).
Model default: `gemini-3.5-flash-lite` (fallback otomatis jika model lama 404).
Dapat API key di: https://aistudio.google.com
