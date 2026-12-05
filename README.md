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

## Test & Build

```bash
npm test
npm run build
```

## Deploy ke Vercel
1. Push ke GitHub
2. Connect repo di vercel.com
3. Deploy otomatis!

## AI Parsing
Pakai Gemini API (ada free tier; limit mengikuti quota Google AI Studio).
Dapat API key di: https://aistudio.google.com
