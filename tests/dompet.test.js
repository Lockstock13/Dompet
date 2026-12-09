import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, test } from "node:test";

import { APP_VERSION, normalizeCategoryForType } from "../src/constants/categories.js";
import { buildDemoTransactions } from "../src/constants/demoData.js";
import {
  answerFinanceQuestionLocally,
  isFinanceQuestion,
  suggestAlternateCategories,
} from "../src/services/chatAssistant.js";
import { sanitizeGeminiPayload } from "../src/services/geminiParser.js";
import { cleanParsedNote, extractAmount, parseLocalTransactions } from "../src/services/localParser.js";
import {
  compareTxDesc,
  getLastNMonths,
  isSameMonth,
  isValidDateStr,
  parseDateParts,
  shiftDaysStr,
} from "../src/utils/date.js";
import {
  buildBackupPayload,
  buildCSVContent,
  csvCell,
  mergeTransactions,
  parseBackupObject,
  parseCSVTransactions,
} from "../src/utils/export.js";
import {
  buildAllocationSlices,
  buildBudgetStatus,
  buildExpenseBreakdown,
  buildRollingCashflow,
  calculatePeriodStats,
  checkTransactionAnomaly,
  compareAmountDesc,
  filterTransactions,
  getQuickTemplates,
  getThreeMonthConsistency,
} from "../src/utils/finance.js";
import {
  formatRp,
  formatShort,
  formatSignedRp,
  formatThousandsInput,
  maskApiKey,
  parseAmountInput,
} from "../src/utils/format.js";

describe("date utilities", () => {
  it("parses valid YYYY-MM-DD strictly without timezone drift", () => {
    assert.deepEqual(parseDateParts("2026-04-01"), { year: 2026, monthIndex: 3, day: 1 });
    assert.equal(isValidDateStr("2026-02-29"), false);
    assert.equal(isValidDateStr("2026-02-28"), true);
    assert.equal(isSameMonth("2026-04-01", 2026, 3), true);
    assert.equal(isSameMonth("2026-03-31", 2026, 3), false);
  });

  it("wraps years correctly in getLastNMonths", () => {
    const months = getLastNMonths(2026, 0, 3);
    assert.deepEqual(
      months.map((m) => m.key),
      ["2025-11", "2025-12", "2026-01"]
    );
  });

  it("sorts transactions deterministically on the same date using numeric id", () => {
    const a = { id: 100, date: "2026-04-01" };
    const b = { id: 200, date: "2026-04-01" };
    const c = { id: 50, date: "2026-04-02" };
    const sorted = [a, b, c].sort(compareTxDesc);
    assert.deepEqual(sorted, [c, b, a]);
  });
});

describe("format utilities", () => {
  it("formats currency, privacy masking, and numeric inputs properly", () => {
    assert.equal(formatRp(45000), "Rp 45.000");
    assert.equal(formatSignedRp(-45000), "-Rp 45.000");
    assert.equal(formatRp(45000, true), "Rp ••••••");
    assert.equal(formatSignedRp(45000, true), "Rp ••••••");
    assert.equal(formatShort(45000, true), "Rp ••••");
    assert.equal(formatShort(1500000), "Rp 1.5jt");
    assert.equal(formatShort(2000000), "Rp 2jt");
    assert.equal(formatShort(45000), "Rp 45rb");
    assert.equal(formatThousandsInput("1500000"), "1.500.000");
    assert.equal(parseAmountInput("1.500.000"), 1500000);
    assert.equal(maskApiKey("AIzaSyABC123456789xyz"), "AIza••••••••9xyz");
  });
});

describe("finance calculations (Y = C + I + S)", () => {
  const sampleTxs = [
    { id: 1, type: "income", categoryId: "salary", amount: 10_000_000, date: "2026-04-01" },
    { id: 2, type: "expense", categoryId: "food", amount: 3_000_000, date: "2026-04-02" },
    { id: 3, type: "expense", categoryId: "unknown_cat", amount: 500_000, date: "2026-04-03" },
    { id: 4, type: "saving", categoryId: "emergency", amount: 1_500_000, date: "2026-04-04" },
    { id: 5, type: "saving", categoryId: "investment", amount: 1_000_000, date: "2026-04-05" },
    { id: 6, type: "income", categoryId: "salary", amount: 8_000_000, date: "2026-03-01" },
    { id: 7, type: "saving", categoryId: "goal", amount: 2_000_000, date: "2026-03-10" },
  ];

  it("computes monthly Y, C, S, I, counts, ratios, balance, and health score", () => {
    const stats = calculatePeriodStats(sampleTxs, 2026, 3);
    assert.equal(stats.totalY, 10_000_000);
    assert.equal(stats.totalC, 3_500_000);
    assert.equal(stats.totalS, 1_500_000);
    assert.equal(stats.totalI, 1_000_000);
    assert.equal(stats.countY, 1);
    assert.equal(stats.countC, 2);
    assert.equal(stats.countS, 1);
    assert.equal(stats.countI, 1);
    assert.equal(stats.consumptionRatio, 35);
    assert.equal(stats.savingRatio, 15);
    assert.equal(stats.investRatio, 10);
    assert.equal(stats.balance, 4_000_000);
    assert.equal(stats.healthScore, 25);

    const rolling = buildRollingCashflow(sampleTxs, 2026, 3, 6);
    assert.equal(rolling.length, 6);
    assert.equal(rolling[4].Y, 8_000_000);
    assert.equal(rolling[5].Y, 10_000_000);

    const slices = buildAllocationSlices(stats);
    assert.equal(slices.length, 4);

    const breakdown = buildExpenseBreakdown(stats.monthTxs, stats.totalC);
    assert.equal(breakdown[0].id, "food");
    assert.equal(breakdown[1].id, "other_expense");
    assert.equal(breakdown[1].total, 500_000);
  });

  it("evaluates 3-month consistency and budget status", () => {
    const consistency = getThreeMonthConsistency(sampleTxs, 2026, 3, 20);
    assert.equal(consistency.metCount, 2);

    assert.equal(buildBudgetStatus(3_500_000, 4_000_000).status, "warning");
    assert.equal(buildBudgetStatus(4_500_000, 4_000_000).over, 500_000);
    assert.equal(buildBudgetStatus(4_500_000, 4_000_000).status, "over");
  });

  it("filters transactions and builds quick templates + amount sorting", () => {
    const filtered = filterTransactions(
      sampleTxs,
      {
        filterType: "expense",
        categoryId: "food",
        onlySelectedMonth: true,
        year: 2026,
        monthIndex: 3,
      },
      compareTxDesc
    );
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 2);

    const byAmount = sampleTxs.slice().sort(compareAmountDesc);
    assert.equal(byAmount[0].amount, 10_000_000);

    const dupes = [
      ...sampleTxs,
      { id: 99, type: "expense", categoryId: "food", amount: 3_000_000, date: "2026-04-06" },
    ];
    const templates = getQuickTemplates(dupes, 3);
    assert.equal(templates[0].categoryId, "food");
    assert.equal(templates[0].count, 2);
  });
});

describe("local natural-language parser", () => {
  const fixedNow = new Date(2026, 3, 10, 12, 0, 0);

  it("extracts Indonesian currency formats including dot separators", () => {
    assert.equal(extractAmount("makan 45rb"), 45_000);
    assert.equal(extractAmount("gaji 8.5jt"), 8_500_000);
    assert.equal(extractAmount("kopi 25.000"), 25_000);
    assert.equal(extractAmount("cicilan Rp 1.250.000"), 1_250_000);
    assert.equal(extractAmount("parkir 5000"), 5_000);
    assert.equal(extractAmount("tidak ada angka"), null);
  });

  it("supports yesterday cue, clean note extraction, and batch items", () => {
    const single = parseLocalTransactions("kemarin makan siang 45.000", fixedNow);
    assert.equal(single.length, 1);
    assert.equal(single[0].date, shiftDaysStr(-1, fixedNow));
    assert.equal(single[0].categoryId, "food");
    assert.equal(single[0].amount, 45_000);
    assert.equal(single[0].note, "Makan siang");

    assert.equal(cleanParsedNote("gaji 8jt", "salary"), "Gaji");

    const batch = parseLocalTransactions("kopi 25rb dan parkir 5rb", fixedNow);
    assert.equal(batch.length, 2);
    assert.equal(batch[0].categoryId, "food");
    assert.equal(batch[0].amount, 25_000);
    assert.equal(batch[0].note, "Kopi");
    assert.equal(batch[1].categoryId, "transport");
    assert.equal(batch[1].amount, 5_000);
    assert.equal(batch[1].note, "Parkir");

    const batchYesterday = parseLocalTransactions("kemarin kopi 25rb dan parkir 5rb", fixedNow);
    assert.equal(batchYesterday.length, 2);
    assert.equal(batchYesterday[0].date, shiftDaysStr(-1, fixedNow));
    assert.equal(batchYesterday[1].date, shiftDaysStr(-1, fixedNow));
  });
});

describe("Gemini payload sanitizer", () => {
  it("normalizes categories, filters invalid amounts, and guards bad dates", () => {
    assert.equal(normalizeCategoryForType("expense", "invalid_id"), "other_expense");

    const sanitized = sanitizeGeminiPayload(
      {
        transactions: [
          { type: "expense", categoryId: "bogus", amount: "45000", date: "bad-date", note: "Lunch" },
          { type: "income", categoryId: "salary", amount: -1000, date: "2026-04-10", note: "Bad" },
          { type: "saving", categoryId: "investment", amount: 500000, date: "2026-04-10", note: "Reksadana" },
        ],
      },
      "fallback",
      "2026-04-10"
    );

    assert.equal(sanitized.length, 2);
    assert.equal(sanitized[0].categoryId, "other_expense");
    assert.equal(sanitized[0].amount, 45_000);
    assert.equal(sanitized[0].date, "2026-04-10");
    assert.equal(sanitized[1].type, "saving");
    assert.equal(sanitized[1].categoryId, "investment");
  });
});

describe("export, CSV import, merge, anomaly, and demo utilities", () => {
  it("builds valid CSV with BOM, formula-injection escaping, and parses CSV back", () => {
    const txs = [
      { id: 1, date: "2026-04-10", type: "expense", categoryId: "food", amount: 45000, note: 'Kopi "enak", pagi' },
      { id: 2, date: "2026-04-11", type: "income", categoryId: "salary", amount: 5000000, note: "=1+1" },
    ];
    const csv = buildCSVContent(txs);
    assert.ok(csv.startsWith("\uFEFFTanggal,Tipe,CategoryId,Kategori,Nominal,Catatan\n"));
    assert.ok(csv.includes('"Kopi ""enak"", pagi"'));
    assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
    assert.ok(csv.includes("'=1+1"));

    const parsed = parseCSVTransactions(csv);
    assert.equal(parsed.transactions.length, 2);
    assert.equal(parsed.transactions[1].note, "=1+1");
  });

  it("merges transactions without duplicating existing entries", () => {
    const existing = [
      { id: 1, date: "2026-04-10", type: "expense", categoryId: "food", amount: 45000, note: "Kopi" },
    ];
    const incoming = [
      { id: 9, date: "2026-04-10", type: "expense", categoryId: "food", amount: 45000, note: " kopi " },
      { id: 10, date: "2026-04-11", type: "income", categoryId: "salary", amount: 5000000, note: "Gaji" },
    ];
    const res = mergeTransactions(existing, incoming);
    assert.equal(res.addedCount, 1);
    assert.equal(res.skippedDuplicates, 1);
    assert.equal(res.merged.length, 2);
  });

  it("detects unusual amounts and far-future dates cleanly", () => {
    const fixedNow = new Date(2026, 3, 10);
    assert.ok(checkTransactionAnomaly({ type: "expense", amount: 15_000_000, date: "2026-04-10" }, fixedNow));
    assert.ok(checkTransactionAnomaly({ type: "expense", amount: 50_000, date: "2026-05-01" }, fixedNow));
    assert.equal(checkTransactionAnomaly({ type: "expense", amount: 50_000, date: "2026-04-10" }, fixedNow), null);
  });

  it("generates realistic 3-month demo dataset tagged with isDemo", () => {
    const demo = buildDemoTransactions(new Date(2026, 3, 15));
    assert.ok(demo.length >= 15);
    assert.ok(demo.every((t) => t.isDemo === true && t.amount > 0));
  });

  it("round-trips v2 backup with budgets and deduplicates missing/duplicate IDs", () => {
    const payload = buildBackupPayload({
      transactions: [
        { id: 10, date: "2026-04-10", type: "expense", categoryId: "food", amount: 30000, note: "Bakso" },
        { id: 10, date: "2026-04-10", type: "income", categoryId: "salary", amount: 5000000, note: "Gaji" },
      ],
      geminiModel: "gemini-2.5-flash",
      healthTarget: 25,
      defaultBudget: 3_500_000,
      budgets: { "2026-04": 3000000, "invalid-key": 1000 },
    });

    const restored = parseBackupObject(payload);
    assert.equal(restored.transactions.length, 2);
    assert.notEqual(restored.transactions[0].id, restored.transactions[1].id);
    assert.equal(restored.healthTarget, 25);
    assert.equal(restored.defaultBudget, 3_500_000);
    assert.deepEqual(restored.budgets, { "2026-04": 3000000 });
  });
});

describe("chat assistant Q&A and category suggestion utilities", () => {
  it("suggests up to 2 valid alternative category IDs for quick correction", () => {
    assert.deepEqual(suggestAlternateCategories("food"), ["shopping", "entertainment"]);
    assert.deepEqual(suggestAlternateCategories("investment"), ["goal", "emergency"]);
    assert.deepEqual(suggestAlternateCategories("unknown_cat"), []);
  });

  it("distinguishes conversational questions from transaction entries", () => {
    assert.equal(isFinanceQuestion("bulan ini boros di mana?"), true);
    assert.equal(isFinanceQuestion("sisa budget berapa"), true);
    assert.equal(isFinanceQuestion("aman nggak jajan 200rb?"), true);
    assert.equal(isFinanceQuestion("makan siang 45rb"), false);
    assert.equal(isFinanceQuestion("gajian 8jt"), false);
  });

  it("answers offline finance questions from active month data", () => {
    const txs = [
      { id: 1, date: "2026-04-02", type: "income", categoryId: "salary", amount: 8_000_000, note: "Gaji" },
      { id: 2, date: "2026-04-05", type: "expense", categoryId: "food", amount: 1_200_000, note: "Makan" },
      { id: 3, date: "2026-04-06", type: "expense", categoryId: "transport", amount: 400_000, note: "Bensin" },
      { id: 4, date: "2026-04-07", type: "saving", categoryId: "emergency", amount: 2_000_000, note: "Darurat" },
    ];

    const topReply = answerFinanceQuestionLocally({
      text: "bulan ini boros di mana?",
      transactions: txs,
      year: 2026,
      monthIndex: 3,
      cBudget: 3_000_000,
      healthTarget: 20,
    });
    assert.ok(topReply.includes("Makan & Minum"));
    assert.ok(topReply.includes("1.200.000"));

    const affordReply = answerFinanceQuestionLocally({
      text: "aman nggak jajan 200rb?",
      transactions: txs,
      year: 2026,
      monthIndex: 3,
      cBudget: 3_000_000,
      healthTarget: 20,
    });
    assert.ok(affordReply.includes("Masih aman"));
    assert.ok(affordReply.includes("1.200.000"));

    const budgetReply = answerFinanceQuestionLocally({
      text: "sisa budget berapa?",
      transactions: txs,
      year: 2026,
      monthIndex: 3,
      cBudget: 3_000_000,
    });
    assert.ok(budgetReply.includes("1.400.000"));

    const savingReply = answerFinanceQuestionLocally({
      text: "berapa tabungan dan health score?",
      transactions: txs,
      year: 2026,
      monthIndex: 3,
      cBudget: 3_000_000,
      healthTarget: 20,
    });
    assert.ok(savingReply.includes("25%"));
    assert.ok(savingReply.includes("mencapai target 20%"));

    const deficitReply = answerFinanceQuestionLocally({
      text: "aman nggak jajan 200rb?",
      transactions: [
        { id: 1, date: "2026-04-02", type: "expense", categoryId: "food", amount: 45_000, note: "Makan" },
      ],
      year: 2026,
      monthIndex: 3,
      cBudget: 0,
    });
    assert.ok(deficitReply.includes("-Rp 45.000"));
  });
});

test("APP_VERSION matches package.json version", () => {
  const pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8")
  );
  assert.equal(APP_VERSION, pkg.version);
});

test("local parser understands Indonesian number words and slang amounts", () => {
  const now = new Date(2026, 0, 15);

  const kopi = parseLocalTransactions("kopi lima puluh ribu", now);
  assert.equal(kopi.length, 1);
  assert.equal(kopi[0].categoryId, "food");
  assert.equal(kopi[0].amount, 50_000);
  assert.equal(kopi[0].note, "Kopi");

  const cicilan = parseLocalTransactions("dua juta buat cicilan", now);
  assert.equal(cicilan[0].categoryId, "cicilan");
  assert.equal(cicilan[0].amount, 2_000_000);

  const nabung = parseLocalTransactions("nabung sejuta", now);
  assert.equal(nabung[0].categoryId, "goal");
  assert.equal(nabung[0].type, "saving");
  assert.equal(nabung[0].amount, 1_000_000);

  const setengah = parseLocalTransactions("nabung setengah juta", now);
  assert.equal(setengah[0].amount, 500_000);

  const bensin = parseLocalTransactions("gocap buat bensin", now);
  assert.equal(bensin[0].categoryId, "transport");
  assert.equal(bensin[0].amount, 50_000);

  const parkir = parseLocalTransactions("parkir 5 rebu", now);
  assert.equal(parkir[0].categoryId, "transport");
  assert.equal(parkir[0].amount, 5_000);
  assert.equal(parkir[0].note, "Parkir");

  const ceban = parseLocalTransactions("bayar parkir ceban", now);
  assert.equal(ceban[0].amount, 10_000);
});

test("local parser understands richer relative and explicit dates", () => {
  const now = new Date(2026, 0, 15);

  const gajian = parseLocalTransactions("2 hari lalu gajian 8jt", now);
  assert.equal(gajian[0].date, "2026-01-13");
  assert.equal(gajian[0].categoryId, "salary");

  const duaHari = parseLocalTransactions("dua hari yang lalu kopi 25rb", now);
  assert.equal(duaHari[0].date, "2026-01-13");
  assert.equal(duaHari[0].note, "Kopi");

  const besok = parseLocalTransactions("besok bayar kos 1.5jt", now);
  assert.equal(besok[0].date, "2026-01-16");
  assert.equal(besok[0].categoryId, "utilities");

  const lusa = parseLocalTransactions("lusa kopi 25rb", now);
  assert.equal(lusa[0].date, "2026-01-17");

  const tgl = parseLocalTransactions("tgl 5 kopi 25rb", now);
  assert.equal(tgl[0].date, "2026-01-05");
  assert.equal(tgl[0].note, "Kopi");

  const explicit = parseLocalTransactions("parkir 5rb tanggal 12/05/2026", now);
  assert.equal(explicit[0].date, "2026-05-12");

  const monthName = parseLocalTransactions("kopi 25rb 5 mei 2026", now);
  assert.equal(monthName[0].date, "2026-05-05");
  assert.equal(monthName[0].note, "Kopi");

  const mingguLalu = parseLocalTransactions("minggu lalu beli pulsa 50rb", now);
  assert.equal(mingguLalu[0].date, "2026-01-08");
});

test("local parser disambiguates ojol rides vs driver income and tiket konser", () => {
  const now = new Date(2026, 0, 15);

  const ride = parseLocalTransactions("naik ojol 20rb", now);
  assert.equal(ride[0].type, "expense");
  assert.equal(ride[0].categoryId, "transport");
  assert.equal(ride[0].amount, 20_000);

  const driver = parseLocalTransactions("ngojek dapat 150rb", now);
  assert.equal(driver[0].type, "income");
  assert.equal(driver[0].categoryId, "freelance");
  assert.equal(driver[0].amount, 150_000);

  const konser = parseLocalTransactions("tiket konser 300rb", now);
  assert.equal(konser[0].categoryId, "entertainment");
  assert.equal(konser[0].amount, 300_000);

  const gorengan = parseLocalTransactions("gorengan 10rb", now);
  assert.equal(gorengan[0].categoryId, "food");
});
