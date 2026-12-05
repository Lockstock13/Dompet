import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_HEALTH_TARGET,
  MAX_HEALTH_TARGET,
  MIN_HEALTH_TARGET,
  MONTHS,
  VALID_TX_TYPES,
  getCat,
  getTypeForCategory,
  normalizeCategoryForType,
} from "../constants/categories.js";
import { compareTxAsc, isValidDateStr, isValidMonthKey, pad2, todayStr } from "./date.js";
import { buildExpenseBreakdown, calculatePeriodStats } from "./finance.js";
import { createId } from "./id.js";

/**
 * Sanitize a single CSV cell against quote escaping and spreadsheet formula injection.
 */
export function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  const escaped = s.replace(/"/g, '""');
  return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}

export function buildCSVContent(transactions) {
  const header = ["Tanggal", "Tipe", "CategoryId", "Kategori", "Nominal", "Catatan"];
  const rows = transactions.map((t) =>
    [
      t.date,
      t.type,
      t.categoryId,
      getCat(t.categoryId).label,
      t.amount,
      t.note || "",
    ]
      .map(csvCell)
      .join(",")
  );
  return "\uFEFF" + header.join(",") + "\n" + rows.join("\n");
}

function parseCSVRows(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/**
 * Parse a CSV string (exported from dompet or generic Date/Amount/Note CSV) into transactions.
 */
export function parseCSVTransactions(csvText) {
  const rows = parseCSVRows(csvText);
  if (rows.length < 2) {
    throw new Error("File CSV kosong atau hanya berisi header.");
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idxDate = headers.findIndex((h) => h.includes("tanggal") || h === "date");
  const idxType = headers.findIndex((h) => h.includes("tipe") || h === "type");
  const idxCatId = headers.findIndex((h) => h === "categoryid" || h === "category_id");
  const idxAmount = headers.findIndex((h) => h.includes("nominal") || h === "amount" || h.includes("jumlah"));
  const idxNote = headers.findIndex((h) => h.includes("catatan") || h === "note" || h.includes("deskripsi"));

  if (idxDate === -1 || idxAmount === -1) {
    throw new Error("Header CSV wajib memiliki kolom Tanggal dan Nominal.");
  }

  const transactions = [];
  let skippedCount = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i];
    const rawDate = (cols[idxDate] || "").trim();
    const rawAmount = String(cols[idxAmount] || "").replace(/[^\d-]/g, "");
    const amount = Math.abs(parseInt(rawAmount, 10));

    if (!isValidDateStr(rawDate) || !Number.isFinite(amount) || amount <= 0) {
      skippedCount += 1;
      continue;
    }

    const rawCat = idxCatId !== -1 ? (cols[idxCatId] || "").trim() : "";
    const rawType = idxType !== -1 ? (cols[idxType] || "").trim().toLowerCase() : "";
    const inferredType = getTypeForCategory(rawCat);
    const type = VALID_TX_TYPES.has(rawType)
      ? rawType
      : rawType === "pemasukan" || rawType === "masuk"
      ? "income"
      : rawType === "tabungan"
      ? "saving"
      : inferredType || "expense";

    const categoryId = normalizeCategoryForType(type, rawCat);
    const rawNote = idxNote !== -1 ? (cols[idxNote] || "").trim() : "";
    const note = rawNote.startsWith("'") ? rawNote.slice(1) : rawNote;

    transactions.push({
      id: createId(),
      date: rawDate,
      type,
      categoryId,
      amount,
      note,
    });
  }

  if (transactions.length === 0) {
    throw new Error("Tidak ada baris transaksi valid yang ditemukan di CSV.");
  }

  return { transactions, skippedCount };
}

/**
 * Merge incoming transactions into existing ones while avoiding duplicates.
 */
export function mergeTransactions(existing, incoming) {
  const fingerprint = (tx) =>
    `${tx.date}|${tx.type}|${tx.categoryId}|${tx.amount}|${String(tx.note || "").trim().toLowerCase()}`;

  const seenIds = new Set(existing.map((t) => t.id));
  const seenFingerprints = new Set(existing.map(fingerprint));
  const added = [];
  let skippedDuplicates = 0;

  for (const item of incoming) {
    const fp = fingerprint(item);
    if (seenFingerprints.has(fp)) {
      skippedDuplicates += 1;
      continue;
    }
    seenFingerprints.add(fp);

    let id = item.id;
    if ((typeof id !== "number" && typeof id !== "string") || id === "" || seenIds.has(id)) {
      id = createId();
    }
    seenIds.add(id);

    added.push({ ...item, id });
  }

  return {
    merged: [...added, ...existing],
    addedCount: added.length,
    skippedDuplicates,
  };
}

export function downloadText(filename, text, mime = "text/plain") {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportTransactionsCSV(transactions, filename) {
  downloadText(filename, buildCSVContent(transactions), "text/csv;charset=utf-8");
}

export function buildBackupFilename(now = new Date()) {
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(
    now.getHours()
  )}${pad2(now.getMinutes())}`;
  return `dompet-backup-${stamp}.json`;
}

export function buildBackupPayload({
  transactions,
  geminiModel,
  healthTarget,
  defaultBudget = 0,
  budgets = {},
  now = new Date(),
}) {
  return {
    version: 2,
    exportedAt: now.toISOString(),
    app: "dompet",
    data: {
      transactions,
      geminiModel,
      healthTarget,
      defaultBudget,
      budgets,
    },
  };
}

export async function shareOrDownloadBackup(payload) {
  const json = JSON.stringify(payload, null, 2);
  const filename = buildBackupFilename();

  try {
    const file = new File([json], filename, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({
        title: "dompet. backup",
        text: "Backup data dompet. (JSON). Simpan di Google Drive atau penyimpanan aman lainnya.",
        files: [file],
      });
      return "shared";
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      return "cancelled";
    }
  }

  downloadText(filename, json, "application/json;charset=utf-8");
  return "downloaded";
}

/**
 * Parse and sanitize a backup object (supports v1 and v2 formats).
 */
export function parseBackupObject(obj) {
  const txs = obj?.data?.transactions;
  if (!Array.isArray(txs)) {
    throw new Error("Format file backup tidak valid (daftar transaksi tidak ditemukan).");
  }

  const seenIds = new Set();
  const transactions = txs
    .filter((t) => t && typeof t === "object")
    .map((t) => {
      const type = VALID_TX_TYPES.has(t.type) ? t.type : "expense";
      const categoryId = normalizeCategoryForType(type, t.categoryId);
      const rawAmount = typeof t.amount === "number" ? t.amount : parseInt(t.amount, 10);
      const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) : 0;
      const date = isValidDateStr(t.date) ? t.date : todayStr();

      let id = t.id;
      if ((typeof id !== "number" && typeof id !== "string") || id === "" || seenIds.has(id)) {
        id = createId();
      }
      seenIds.add(id);

      return {
        id,
        date,
        type,
        categoryId,
        amount,
        note: typeof t.note === "string" ? t.note : "",
      };
    })
    .filter((t) => t.amount > 0);

  const rawModel = obj?.data?.geminiModel;
  const geminiModel =
    typeof rawModel === "string" && rawModel.trim() ? rawModel.trim() : DEFAULT_GEMINI_MODEL;

  const rawTarget = parseInt(obj?.data?.healthTarget, 10);
  const healthTarget =
    Number.isFinite(rawTarget) && rawTarget > 0
      ? Math.min(Math.max(rawTarget, MIN_HEALTH_TARGET), MAX_HEALTH_TARGET)
      : DEFAULT_HEALTH_TARGET;

  const rawBudgets = obj?.data?.budgets;
  const budgets = {};
  if (rawBudgets && typeof rawBudgets === "object" && !Array.isArray(rawBudgets)) {
    for (const [monthKey, val] of Object.entries(rawBudgets)) {
      if (!isValidMonthKey(monthKey)) continue;
      const n = parseInt(val, 10);
      if (Number.isFinite(n) && n > 0) {
        budgets[monthKey] = n;
      }
    }
  }

  const rawDefaultBudget = parseInt(obj?.data?.defaultBudget, 10);
  const defaultBudget =
    Number.isFinite(rawDefaultBudget) && rawDefaultBudget > 0 ? rawDefaultBudget : 0;

  return {
    transactions,
    geminiModel,
    healthTarget,
    defaultBudget,
    budgets,
  };
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function buildMonthlyReportHTML({ transactions, year, monthIndex, cBudget = 0 }) {
  const monthLabel = `${MONTHS[monthIndex]} ${year}`;
  const stats = calculatePeriodStats(transactions, year, monthIndex);
  const txs = stats.monthTxs.slice().sort(compareTxAsc);
  const topExpense = buildExpenseBreakdown(stats.monthTxs, stats.totalC).slice(0, 10);

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>dompet. laporan ${escapeHtml(monthLabel)}</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial; margin: 24px; color: #111; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 16px; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 12px 0 18px; }
    .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px; }
    .k { font-size: 11px; color: #555; }
    .v { font-size: 16px; font-weight: 700; margin-top: 3px; font-variant-numeric: tabular-nums; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border-bottom: 1px solid #eee; padding: 8px 6px; text-align: left; font-size: 12px; vertical-align: top; }
    th { font-size: 11px; color: #555; }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .muted { color: #666; }
    @media print {
      body { margin: 12mm; }
      .no-print { display: none; }
      a { color: inherit; text-decoration: none; }
    }
  </style>
</head>
<body>
  <h1>dompet. — Laporan Bulanan</h1>
  <div class="sub">${escapeHtml(monthLabel)} · ${txs.length} transaksi${
    cBudget > 0 ? ` · Budget Konsumsi: Rp ${cBudget.toLocaleString("id-ID")}` : ""
  }</div>

  <div class="grid">
    <div class="card"><div class="k">Pemasukan (Y)</div><div class="v">Rp ${stats.totalY.toLocaleString("id-ID")}</div></div>
    <div class="card"><div class="k">Konsumsi (C)</div><div class="v">Rp ${stats.totalC.toLocaleString("id-ID")}</div></div>
    <div class="card"><div class="k">Tabungan (S)</div><div class="v">Rp ${stats.totalS.toLocaleString("id-ID")}</div></div>
    <div class="card"><div class="k">Investasi (I)</div><div class="v">Rp ${stats.totalI.toLocaleString("id-ID")}</div></div>
    <div class="card"><div class="k">Saldo Bersih</div><div class="v">Rp ${stats.balance.toLocaleString("id-ID")}</div></div>
    <div class="card"><div class="k">Health Score</div><div class="v">${stats.healthScore}%</div></div>
  </div>

  ${
    topExpense.length
      ? `
    <div class="card">
      <div style="font-weight:700;margin-bottom:6px;">Top Pengeluaran</div>
      <table>
        <thead><tr><th>Kategori</th><th>Total</th><th>Porsi</th></tr></thead>
        <tbody>
          ${topExpense
            .map(
              (c) =>
                `<tr><td>${escapeHtml(`${c.emoji} ${c.label}`)}</td><td class="num">Rp ${Number(
                  c.total || 0
                ).toLocaleString("id-ID")}</td><td class="num">${c.pct}%</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `
      : ""
  }

  <div class="card" style="margin-top:10px;">
    <div style="font-weight:700;margin-bottom:6px;">Detail Transaksi</div>
    <table>
      <thead><tr><th>Tanggal</th><th>Tipe</th><th>Kategori</th><th>Nominal</th><th>Catatan</th></tr></thead>
      <tbody>
        ${txs
          .map((t) => {
            const cat = getCat(t.categoryId);
            const prefix = t.type === "income" ? "+" : t.type === "saving" ? "→ " : "-";
            return `<tr>
            <td class="num">${escapeHtml(t.date)}</td>
            <td class="muted">${escapeHtml(t.type)}</td>
            <td>${escapeHtml(`${cat.emoji} ${cat.label}`)}</td>
            <td class="num">${escapeHtml(`${prefix}Rp ${Number(t.amount || 0).toLocaleString("id-ID")}`)}</td>
            <td>${escapeHtml(t.note || "")}</td>
          </tr>`;
          })
          .join("")}
      </tbody>
    </table>
    <div class="no-print" style="margin-top:10px;color:#666;font-size:12px;">Tips: pada dialog cetak, pilih “Simpan sebagai PDF” (Save as PDF).</div>
  </div>

  <script>setTimeout(() => window.print(), 250);</script>
</body>
</html>`;
}

export function openMonthlyReportPrint(params) {
  const html = buildMonthlyReportHTML(params);
  const w = window.open("", "_blank");
  if (!w) {
    return false;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  return true;
}
