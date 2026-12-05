import { formatLocalDate, shiftDaysStr } from "../utils/date.js";
import { createId } from "../utils/id.js";

/**
 * Generate a realistic 3-month Indonesian personal finance sample dataset
 * so new users can explore Dashboard metrics, charts, and filters safely.
 */
export function buildDemoTransactions(now = new Date()) {
  const m0 = new Date(now.getFullYear(), now.getMonth(), 1);
  const m1 = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const m2 = new Date(now.getFullYear(), now.getMonth() - 2, 1);

  const dayInMonth = (monthStart, day) => {
    const maxDay = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    const clamped = Math.min(Math.max(day, 1), maxDay);
    return formatLocalDate(new Date(monthStart.getFullYear(), monthStart.getMonth(), clamped));
  };

  const today = formatLocalDate(now);
  const yesterday = shiftDaysStr(-1, now);

  const raw = [
    // Current month
    { type: "income", categoryId: "salary", amount: 9_000_000, note: "Gaji bulanan", date: dayInMonth(m0, 1) },
    { type: "saving", categoryId: "emergency", amount: 1_200_000, note: "Dana darurat", date: dayInMonth(m0, 2) },
    { type: "saving", categoryId: "investment", amount: 1_000_000, note: "Reksa dana indeks", date: dayInMonth(m0, 3) },
    { type: "expense", categoryId: "utilities", amount: 850_000, note: "Listrik & WiFi", date: dayInMonth(m0, 4) },
    { type: "expense", categoryId: "cicilan", amount: 1_100_000, note: "Cicilan laptop", date: dayInMonth(m0, 5) },
    { type: "income", categoryId: "freelance", amount: 1_500_000, note: "Desain landing page", date: yesterday },
    { type: "expense", categoryId: "shopping", amount: 420_000, note: "Belanja mingguan", date: yesterday },
    { type: "expense", categoryId: "transport", amount: 85_000, note: "Isi bensin & tol", date: today },
    { type: "expense", categoryId: "food", amount: 48_000, note: "Makan siang & kopi", date: today },

    // 1 month ago
    { type: "income", categoryId: "salary", amount: 9_000_000, note: "Gaji bulanan", date: dayInMonth(m1, 1) },
    { type: "saving", categoryId: "emergency", amount: 1_000_000, note: "Dana darurat", date: dayInMonth(m1, 3) },
    { type: "saving", categoryId: "investment", amount: 1_000_000, note: "Reksa dana rutin", date: dayInMonth(m1, 3) },
    { type: "expense", categoryId: "utilities", amount: 820_000, note: "Listrik, air & internet", date: dayInMonth(m1, 6) },
    { type: "expense", categoryId: "food", amount: 1_650_000, note: "Makan harian", date: dayInMonth(m1, 15) },
    { type: "expense", categoryId: "entertainment", amount: 320_000, note: "Nonton & langganan", date: dayInMonth(m1, 20) },

    // 2 months ago
    { type: "income", categoryId: "salary", amount: 8_500_000, note: "Gaji bulanan", date: dayInMonth(m2, 1) },
    { type: "saving", categoryId: "goal", amount: 1_800_000, note: "Tabungan liburan", date: dayInMonth(m2, 2) },
    { type: "expense", categoryId: "utilities", amount: 790_000, note: "Utilitas bulanan", date: dayInMonth(m2, 5) },
    { type: "expense", categoryId: "food", amount: 1_540_000, note: "Makan & minum", date: dayInMonth(m2, 18) },
    { type: "expense", categoryId: "transport", amount: 460_000, note: "Transport & bensin", date: dayInMonth(m2, 22) },
  ];

  return raw.map((item) => ({
    ...item,
    id: createId(),
    isDemo: true,
  }));
}
