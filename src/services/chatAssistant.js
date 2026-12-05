import { DEFAULT_GEMINI_MODEL, MONTHS, getCat } from "../constants/categories.js";
import { extractAmount } from "./localParser.js";
import {
  buildBudgetStatus,
  buildExpenseBreakdown,
  calculatePeriodStats,
} from "../utils/finance.js";
import { formatRp, formatShort, formatSignedRp } from "../utils/format.js";

const ALTERNATE_CATEGORY_MAP = {
  food: ["shopping", "entertainment"],
  shopping: ["food", "fashion"],
  transport: ["utilities", "shopping"],
  utilities: ["cicilan", "shopping"],
  entertainment: ["food", "selfcare"],
  cicilan: ["utilities", "other_expense"],
  selfcare: ["fashion", "health"],
  health: ["selfcare", "other_expense"],
  fashion: ["shopping", "gifts"],
  education: ["other_expense", "entertainment"],
  gifts: ["food", "other_expense"],
  other_expense: ["food", "shopping"],
  salary: ["freelance", "bonus"],
  freelance: ["salary", "bonus"],
  bonus: ["salary", "transfer_in"],
  investment_return: ["bonus", "other_income"],
  transfer_in: ["freelance", "other_income"],
  other_income: ["freelance", "transfer_in"],
  emergency: ["goal", "investment"],
  goal: ["emergency", "investment"],
  investment: ["goal", "emergency"],
};

/**
 * Return up to 2 sensible alternative category IDs for quick 1-tap draft correction.
 */
export function suggestAlternateCategories(categoryId) {
  return ALTERNATE_CATEGORY_MAP[categoryId] || [];
}

/**
 * Detect whether the user's chat input is a conversational finance question rather than a transaction log.
 */
export function isFinanceQuestion(text) {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return false;

  const hasAmount = extractAmount(t) !== null;

  // Questions asking affordability with a hypothetical amount ("aman nggak jajan 200rb?")
  if (
    hasAmount &&
    /\b(aman|cukup|boleh|mampu|sisa|kebanyakan|over)\b|\?/.test(t)
  ) {
    return true;
  }

  // Transaction entry with an explicit amount should stay a transaction
  if (hasAmount) return false;

  // Conversational question markers without amount
  return /\?|\b(berapa|mana|boros|terbesar|terbanyak|sisa|budget|anggaran|saldo|tabungan|investasi|pengeluaran|pemasukan|health|skor|ringkasan|rekap|gimana|bagaimana|aman)\b/.test(
    t
  );
}

/**
 * Answer common personal finance questions offline from the active month's data.
 */
export function answerFinanceQuestionLocally({
  text,
  transactions,
  year,
  monthIndex,
  cBudget = 0,
  healthTarget = 20,
}) {
  const t = String(text || "").trim().toLowerCase();
  const monthLabel = `${MONTHS[monthIndex]} ${year}`;
  const stats = calculatePeriodStats(transactions, year, monthIndex);
  const budgetStatus = buildBudgetStatus(stats.totalC, cBudget);
  const breakdown = buildExpenseBreakdown(stats.monthTxs, stats.totalC);

  if (stats.monthTxs.length === 0 && !/\b(budget|anggaran)\b/.test(t)) {
    return `Belum ada transaksi di ${monthLabel}. Coba ketik transaksi pertamamu, misalnya "makan siang 35rb".`;
  }

  const hypotheticalAmt = extractAmount(t);

  // 1. Affordability question ("aman nggak beli 200rb?")
  if (hypotheticalAmt !== null) {
    const parts = [];
    if (budgetStatus.hasBudget) {
      const afterBudget = budgetStatus.left - hypotheticalAmt;
      if (afterBudget >= 0) {
        parts.push(
          `Masih aman dari budget ${monthLabel}: sisa budget sekarang ${formatRp(
            budgetStatus.left
          )}, setelah ${formatRp(hypotheticalAmt)} masih tersisa ${formatRp(afterBudget)}.`
        );
      } else {
        parts.push(
          `Kalau ditambah ${formatRp(
            hypotheticalAmt
          )}, budget konsumsi ${monthLabel} bakal lewat ${formatRp(Math.abs(afterBudget))}.`
        );
      }
    }
    const afterBalance = stats.balance - hypotheticalAmt;
    parts.push(
      `Saldo bersih bulan ini saat ini ${formatSignedRp(stats.balance)}${
        stats.balance >= 0
          ? ` (setelah itu jadi ${afterBalance >= 0 ? formatRp(afterBalance) : `defisit ${formatRp(Math.abs(afterBalance))}`})`
          : ""
      }.`
    );
    return parts.join("\n");
  }

  // 2. Top / most wasteful expense categories
  if (/\b(boros|terbesar|terbanyak|pengeluaran|jajan|keluar|kategori)\b/.test(t)) {
    if (breakdown.length === 0) {
      return `Belum ada pengeluaran tercatat di ${monthLabel}.`;
    }
    const topList = breakdown
      .slice(0, 3)
      .map((cat, idx) => `${idx + 1}. ${cat.emoji} ${cat.label}: ${formatRp(cat.total)} (${cat.pct}%)`)
      .join("\n");
    return `Pengeluaran terbesar di ${monthLabel} (total ${formatRp(stats.totalC)}):\n\n${topList}`;
  }

  // 3. Budget question
  if (/\b(budget|anggaran|batas|sisa)\b/.test(t) && !/\bsaldo\b/.test(t)) {
    if (!budgetStatus.hasBudget) {
      return `Budget konsumsi untuk ${monthLabel} belum diatur. Kamu bisa mengaturnya di Dashboard.`;
    }
    if (budgetStatus.over > 0) {
      return `Budget konsumsi ${monthLabel} (${formatRp(cBudget)}) sudah terpakai ${formatRp(
        stats.totalC
      )} — lewat ${formatRp(budgetStatus.over)} (${budgetStatus.rawPct}%).`;
    }
    return `Budget konsumsi ${monthLabel}: terpakai ${formatRp(stats.totalC)} dari ${formatRp(
      cBudget
    )} (${budgetStatus.rawPct}%). Sisa aman: ${formatRp(budgetStatus.left)}.`;
  }

  // 4. Saving / Health score question
  if (/\b(tabung|tabungan|nabung|investasi|health|skor|sehat)\b/.test(t)) {
    const statusText =
      stats.healthScore >= healthTarget
        ? `sudah mencapai target ${healthTarget}%!`
        : `masih di bawah target ${healthTarget}%.`;
    return `Tabungan & investasi ${monthLabel}: ${formatRp(
      stats.savedTotal
    )} (Tabungan ${formatRp(stats.totalS)} + Investasi ${formatRp(
      stats.totalI
    )}).\nHealth Score kamu ${stats.healthScore}% — ${statusText}`;
  }

  // 5. General monthly summary
  return `Ringkasan ${monthLabel}:\n• Pemasukan (Y): ${formatShort(
    stats.totalY
  )}\n• Konsumsi (C): ${formatShort(stats.totalC)}\n• Tabungan + Investasi (S+I): ${formatShort(
    stats.savedTotal
  )}\n• Saldo Bersih: ${formatSignedRp(stats.balance)}\n• Health Score: ${stats.healthScore}%`;
}

/**
 * Answer a conversational finance question using Gemini API with aggregated monthly context only.
 */
export async function answerFinanceQuestionWithGemini({
  text,
  transactions,
  year,
  monthIndex,
  cBudget = 0,
  healthTarget = 20,
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
}) {
  const monthLabel = `${MONTHS[monthIndex]} ${year}`;
  const stats = calculatePeriodStats(transactions, year, monthIndex);
  const budgetStatus = buildBudgetStatus(stats.totalC, cBudget);
  const breakdown = buildExpenseBreakdown(stats.monthTxs, stats.totalC)
    .slice(0, 5)
    .map((c) => `${c.label}: Rp ${c.total.toLocaleString("id-ID")} (${c.pct}%)`)
    .join(", ");

  const prompt = `Kamu adalah asisten keuangan pribadi di aplikasi dompet. (framework Y = C + I + S).
Jawab pertanyaan pengguna dalam bahasa Indonesia yang ramah, ringkas, dan praktis (maksimal 3 kalimat pendek).

Data bulan ${monthLabel}:
- Pemasukan (Y): Rp ${stats.totalY.toLocaleString("id-ID")}
- Konsumsi (C): Rp ${stats.totalC.toLocaleString("id-ID")}
- Tabungan (S): Rp ${stats.totalS.toLocaleString("id-ID")}
- Investasi (I): Rp ${stats.totalI.toLocaleString("id-ID")}
- Saldo Bersih: Rp ${stats.balance.toLocaleString("id-ID")}
- Health Score: ${stats.healthScore}% (Target: ${healthTarget}%)
- Budget Konsumsi: ${
    budgetStatus.hasBudget
      ? `Rp ${cBudget.toLocaleString("id-ID")} (terpakai ${budgetStatus.rawPct}%, sisa Rp ${budgetStatus.left.toLocaleString("id-ID")})`
      : "Belum diatur"
  }
- Kategori pengeluaran teratas: ${breakdown || "Belum ada"}

Pertanyaan pengguna: "${text}"`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model || DEFAULT_GEMINI_MODEL
  )}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 256,
      },
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }

  const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!reply) {
    throw new Error("Tidak ada jawaban dari AI.");
  }
  return reply;
}
