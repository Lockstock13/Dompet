import { CATEGORIES, MONTHS, getCat } from "../constants/categories.js";
import { getLastNMonths, isSameMonth, isSameYear, shiftDaysStr } from "./date.js";
import { formatRp } from "./format.js";

/**
 * Compute Y = C + I + S summary metrics for a single month.
 */
export function calculatePeriodStats(transactions, year, monthIndex) {
  const monthTxs = transactions.filter((t) => isSameMonth(t.date, year, monthIndex));

  let totalY = 0;
  let totalC = 0;
  let totalS = 0;
  let totalI = 0;
  let countY = 0;
  let countC = 0;
  let countS = 0;
  let countI = 0;

  for (const tx of monthTxs) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      totalY += amt;
      countY += 1;
    } else if (tx.type === "expense") {
      totalC += amt;
      countC += 1;
    } else if (tx.categoryId === "investment") {
      totalI += amt;
      countI += 1;
    } else if (tx.type === "saving") {
      totalS += amt;
      countS += 1;
    }
  }

  const balance = totalY - totalC - totalS - totalI;
  const savedTotal = totalS + totalI;
  const healthScore = totalY > 0 ? Math.round((savedTotal / totalY) * 100) : 0;
  const consumptionRatio = totalY > 0 ? Math.round((totalC / totalY) * 100) : 0;
  const savingRatio = totalY > 0 ? Math.round((totalS / totalY) * 100) : 0;
  const investRatio = totalY > 0 ? Math.round((totalI / totalY) * 100) : 0;

  return {
    monthTxs,
    totalY,
    totalC,
    totalS,
    totalI,
    countY,
    countC,
    countS,
    countI,
    balance,
    savedTotal,
    healthScore,
    consumptionRatio,
    savingRatio,
    investRatio,
  };
}

/**
 * Evaluate how many of the last N months met the health score target.
 */
export function getThreeMonthConsistency(transactions, year, monthIndex, healthTarget) {
  const months = getLastNMonths(year, monthIndex, 3).map((m) => {
    const stats = calculatePeriodStats(transactions, m.year, m.monthIndex);
    const met = stats.totalY > 0 && stats.healthScore >= healthTarget;
    return {
      ...m,
      score: stats.healthScore,
      hasIncome: stats.totalY > 0,
      met,
    };
  });

  const metCount = months.filter((m) => m.met).length;
  return { months, metCount };
}

/**
 * Build budget utilization details for consumption (C).
 */
export function buildBudgetStatus(totalC, cBudget) {
  if (!cBudget || cBudget <= 0) {
    return {
      hasBudget: false,
      pct: 0,
      rawPct: 0,
      left: 0,
      over: 0,
      status: "none",
    };
  }

  const rawPct = Math.round((totalC / cBudget) * 100);
  const pct = Math.min((totalC / cBudget) * 100, 100);
  const left = Math.max(cBudget - totalC, 0);
  const over = Math.max(totalC - cBudget, 0);
  const status = over > 0 ? "over" : rawPct >= 80 ? "warning" : "safe";

  return {
    hasBudget: true,
    pct,
    rawPct,
    left,
    over,
    status,
  };
}

/**
 * Build sorted expense breakdown across categories for a month.
 * Ensures unknown expense category IDs fall back into "other_expense" instead of disappearing.
 */
export function buildExpenseBreakdown(monthTxs, totalC) {
  const totals = new Map(CATEGORIES.expense.map((c) => [c.id, 0]));

  for (const tx of monthTxs) {
    if (tx.type !== "expense") continue;
    const key = totals.has(tx.categoryId) ? tx.categoryId : "other_expense";
    totals.set(key, totals.get(key) + (Number(tx.amount) || 0));
  }

  return CATEGORIES.expense
    .map((cat) => {
      const total = totals.get(cat.id) || 0;
      const pct = totalC > 0 ? Math.round((total / totalC) * 100) : 0;
      return { ...cat, total, pct };
    })
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
}

/**
 * Build allocation donut slices for the selected month.
 */
export function buildAllocationSlices(stats) {
  const totalOutAndAlloc =
    stats.totalC + stats.totalS + stats.totalI + Math.max(stats.balance, 0);

  return [
    { id: "expense", name: "Konsumsi", value: stats.totalC, color: "#fb923c" },
    { id: "saving", name: "Tabungan", value: stats.totalS, color: "#22d3ee" },
    { id: "investment", name: "Investasi", value: stats.totalI, color: "#a78bfa" },
    { id: "balance", name: "Saldo", value: Math.max(stats.balance, 0), color: "#94a3b8" },
  ]
    .filter((item) => item.value > 0)
    .map((item) => ({
      ...item,
      pct: totalOutAndAlloc > 0 ? Math.round((item.value / totalOutAndAlloc) * 100) : 0,
    }));
}

/**
 * Build 12-month cashflow dataset (Y vs C) for a given year.
 */
export function buildYearlyCashflow(transactions, year) {
  const rows = MONTHS.map((label, monthIndex) => ({
    year,
    monthIndex,
    name: label,
    Y: 0,
    C: 0,
    S: 0,
    I: 0,
  }));

  for (const tx of transactions) {
    if (!isSameYear(tx.date, year)) continue;
    const parts = tx.date.split("-");
    const monthIndex = Number(parts[1]) - 1;
    const row = rows[monthIndex];
    if (!row) continue;

    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") row.Y += amt;
    else if (tx.type === "expense") row.C += amt;
    else if (tx.categoryId === "investment") row.I += amt;
    else if (tx.type === "saving") row.S += amt;
  }

  return rows;
}

/**
 * Build rolling N-month cashflow dataset ending at (year, monthIndex).
 */
export function buildRollingCashflow(transactions, year, monthIndex, count = 6) {
  return getLastNMonths(year, monthIndex, count).map((m) => {
    const stats = calculatePeriodStats(transactions, m.year, m.monthIndex);
    return {
      year: m.year,
      monthIndex: m.monthIndex,
      name: m.label,
      Y: stats.totalY,
      C: stats.totalC,
      S: stats.totalS,
      I: stats.totalI,
    };
  });
}

/**
 * Generate a concise contextual insight message for the Dashboard.
 */
export function getDashboardInsight(stats, healthTarget, budgetStatus) {
  if (budgetStatus.status === "over") {
    return {
      tone: "danger",
      text: `Budget konsumsi bulan ini sudah terpakai ${budgetStatus.rawPct}% (${budgetStatus.rawPct - 100}% melewati batas). Tahan pengeluaran non-esensial dulu, ya.`,
    };
  }

  if (budgetStatus.status === "warning") {
    return {
      tone: "warning",
      text: `Budget konsumsi sudah terpakai ${budgetStatus.rawPct}%. Jaga ritme pengeluaran sampai akhir bulan.`,
    };
  }

  if (stats.totalY <= 0) return null;

  if (stats.consumptionRatio > 70) {
    return {
      tone: "warning",
      text: `Konsumsi bulan ini mencapai ${stats.consumptionRatio}% dari pemasukan. Evaluasi pos pengeluaran terbesar di bawah.`,
    };
  }

  if (stats.healthScore >= healthTarget) {
    return {
      tone: "positive",
      text: `Bagus! Kamu sudah menyisihkan ${stats.healthScore}% dari pemasukan untuk tabungan & investasi (target ${healthTarget}%).`,
    };
  }

  if (stats.balance > 0) {
    return {
      tone: "info",
      text: "Masih ada sisa saldo positif bulan ini. Pertimbangkan mengalokasikannya ke tabungan atau investasi rutin.",
    };
  }

  return null;
}

/**
 * Comparator sorting transactions by largest nominal amount first, then newest date/id.
 */
export function compareAmountDesc(a, b) {
  const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
  if (diff !== 0) return diff;
  return String(b.date || "").localeCompare(String(a.date || ""));
}

/**
 * Build up to `limit` frequent/recent transaction templates for quick 1-tap re-entry.
 */
export function getQuickTemplates(transactions, limit = 4) {
  const map = new Map();
  for (const tx of transactions) {
    if (!tx || !tx.amount || !tx.categoryId) continue;
    const note = (tx.note || "").trim();
    const key = `${tx.type}|${tx.categoryId}|${note.toLowerCase()}|${tx.amount}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        type: tx.type,
        categoryId: tx.categoryId,
        amount: tx.amount,
        note: note || getCat(tx.categoryId).label,
        count: 1,
        latestDate: tx.date,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || String(b.latestDate).localeCompare(String(a.latestDate)))
    .slice(0, limit);
}

/**
 * Detect likely typo anomalies (unusually large expense or far-future date) for gentle confirmation.
 */
export function checkTransactionAnomaly(tx, now = new Date()) {
  const amt = Number(tx?.amount) || 0;
  if (tx?.type === "expense" && amt >= 10_000_000) {
    return `Nominal pengeluaran ${formatRp(amt)} cukup besar — pastikan tidak kelebihan angka nol.`;
  }
  if (amt >= 100_000_000) {
    return `Nominal ${formatRp(amt)} cukup besar — pastikan sudah sesuai.`;
  }
  if (typeof tx?.date === "string" && tx.date > shiftDaysStr(7, now)) {
    return `Tanggal transaksi (${tx.date}) lebih dari 7 hari ke depan. Pastikan tanggal sudah benar.`;
  }
  return null;
}

/**
 * Filter and sort transactions for the Riwayat view.
 */
export function filterTransactions(
  transactions,
  {
    filterType = "all",
    search = "",
    categoryId = "all",
    onlySelectedMonth = false,
    year,
    monthIndex,
  },
  comparator
) {
  const q = search.trim().toLowerCase();

  return transactions
    .filter((tx) => {
      if (onlySelectedMonth && !isSameMonth(tx.date, year, monthIndex)) return false;
      if (filterType !== "all" && tx.type !== filterType) return false;
      if (categoryId !== "all" && tx.categoryId !== categoryId) return false;
      if (!q) return true;
      const noteMatch = (tx.note || "").toLowerCase().includes(q);
      const catMatch = getCat(tx.categoryId).label.toLowerCase().includes(q);
      return noteMatch || catMatch;
    })
    .sort(comparator);
}
