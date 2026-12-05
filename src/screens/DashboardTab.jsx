import { useEffect, useState } from "react";
import { AllocationDonut, CashflowBarChart } from "../components/Charts.jsx";
import {
  IconAlert,
  IconArrowRight,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCloud,
  IconDownload,
  IconHelp,
  IconPrinter,
  IconSend,
  IconSpark,
} from "../components/Icons.jsx";
import { MONTHS, getCat } from "../constants/categories.js";
import {
  loadDashSectionsFromStorage,
  saveDashSectionsToStorage,
} from "../services/storage.js";
import { compareTxDesc, formatDateHuman } from "../utils/date.js";
import {
  buildAllocationSlices,
  buildBudgetStatus,
  buildExpenseBreakdown,
  buildRollingCashflow,
  buildYearlyCashflow,
  getDashboardInsight,
  getThreeMonthConsistency,
} from "../utils/finance.js";
import {
  formatRp,
  formatShort,
  formatSignedRp,
  formatThousandsInput,
  parseAmountInput,
} from "../utils/format.js";

function needsBackupReminder(txCount, lastBackupAt) {
  if (txCount < 10) return false;
  if (!lastBackupAt) return true;
  const ts = Date.parse(lastBackupAt);
  if (!Number.isFinite(ts)) return true;
  const days = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  return days >= 14;
}

const ANALYTIC_TABS = [
  { id: "cashflow", label: "Tren Arus Kas" },
  { id: "top", label: "Pengeluaran Terbesar" },
  { id: "allocation", label: "Donut Alokasi" },
  { id: "export", label: "Ekspor & Backup" },
];

export function DashboardTab({
  transactions,
  stats,
  selectedYear,
  selectedMonth,
  monthDrawerOpen,
  onCloseMonthDrawer,
  onSelectPeriod,
  onJumpToday,
  healthTarget,
  privacyMode,
  lastBackupAt,
  defaultBudget,
  prevMonthBudget,
  cBudget,
  onSaveBudget,
  onClearBudget,
  onNavigateTab,
  onQuickChatSubmit,
  onOpenFilteredHistory,
  onEditTransaction,
  onOpenGuide,
  onLoadDemoData,
  onClearDemoData,
  onExportCSVMonth,
  onExportCSVAll,
  onPrintReport,
  onBackupJSON,
}) {
  const [openSections, setOpenSections] = useState(() => loadDashSectionsFromStorage());
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState("");
  const [quickInput, setQuickInput] = useState("");
  const [backupNudgeDismissed, setBackupNudgeDismissed] = useState(false);

  useEffect(() => {
    setEditingBudget(false);
    setBudgetInput(cBudget > 0 ? formatThousandsInput(cBudget) : "");
  }, [cBudget, selectedMonth, selectedYear]);

  const toggleSection = (id) => {
    setOpenSections((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      saveDashSectionsToStorage(next);
      return next;
    });
  };

  const isOpen = (id) => openSections.includes(id);

  const now = new Date();
  const isCurrentPeriod =
    selectedYear === now.getFullYear() && selectedMonth === now.getMonth();

  const midTarget = Math.max(10, Math.round(healthTarget * 0.5));
  const consistency = getThreeMonthConsistency(
    transactions,
    selectedYear,
    selectedMonth,
    healthTarget
  );
  const budgetStatus = buildBudgetStatus(stats.totalC, cBudget);
  const insight = getDashboardInsight(stats, healthTarget, budgetStatus);
  const pieData = buildAllocationSlices(stats);
  const yearlyData = buildYearlyCashflow(transactions, selectedYear);
  const rolling6Data = buildRollingCashflow(transactions, selectedYear, selectedMonth, 6);
  const catBreakdown = buildExpenseBreakdown(stats.monthTxs, stats.totalC);
  const recentMonthTxs = stats.monthTxs.slice().sort(compareTxDesc).slice(0, 3);

  const showBackupNudge =
    !backupNudgeDismissed && needsBackupReminder(transactions.length, lastBackupAt);
  const hasDemoData = transactions.some((tx) => tx.isDemo);

  const healthTier =
    stats.healthScore >= healthTarget
      ? "positive"
      : stats.healthScore >= midTarget
      ? "warning"
      : "danger";

  const scoreColor =
    healthTier === "positive"
      ? "var(--income)"
      : healthTier === "warning"
      ? "var(--warning)"
      : "var(--danger)";

  const scoreFill =
    healthTier === "positive"
      ? "linear-gradient(90deg,#22d3ee,#4ade80)"
      : healthTier === "warning"
      ? "linear-gradient(90deg,#fbbf24,#f97316)"
      : "var(--danger)";

  const handleSaveBudget = (e) => {
    e.preventDefault();
    const parsed = parseAmountInput(budgetInput);
    onSaveBudget(parsed);
    setEditingBudget(false);
  };

  const basisTotal = Math.max(
    stats.totalY,
    stats.totalC + stats.totalS + stats.totalI,
    0
  );
  const unallocated = Math.max(stats.balance, 0);
  const barSegments =
    basisTotal > 0
      ? [
          { id: "C", label: "Konsumsi", val: stats.totalC, color: "var(--expense)" },
          { id: "S", label: "Tabungan", val: stats.totalS, color: "var(--saving)" },
          { id: "I", label: "Investasi", val: stats.totalI, color: "var(--invest)" },
          { id: "Sisa", label: "Sisa", val: unallocated, color: "#64748b" },
        ]
          .filter((seg) => seg.val > 0)
          .map((seg) => ({
            ...seg,
            pct: Math.round((seg.val / basisTotal) * 100),
            widthPct: (seg.val / basisTotal) * 100,
          }))
      : [];

  return (
    <div className="fade">
      {/* Expandable 12-Month Drawer (opened from Header Period Stepper) */}
      {monthDrawerOpen && (
        <div className="month-drawer fade">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-primary)" }}>
                Pilih Periode
              </span>
              {!isCurrentPeriod && (
                <button
                  type="button"
                  onClick={() => {
                    onJumpToday();
                    onCloseMonthDrawer();
                  }}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#c4b5fd",
                    textDecoration: "underline",
                  }}
                >
                  Bulan Ini
                </button>
              )}
            </div>

            <div className="year-controls">
              <button
                type="button"
                className="year-btn"
                onClick={() => onSelectPeriod(selectedYear - 1, selectedMonth)}
                aria-label="Tahun sebelumnya"
              >
                <IconChevronLeft size={15} />
              </button>
              <span className="year-label num">{selectedYear}</span>
              <button
                type="button"
                className="year-btn"
                onClick={() => onSelectPeriod(selectedYear + 1, selectedMonth)}
                aria-label="Tahun berikutnya"
              >
                <IconChevronRight size={15} />
              </button>
            </div>
          </div>

          <div className="month-drawer-grid">
            {MONTHS.map((label, idx) => (
              <button
                key={label}
                type="button"
                className={`month-grid-btn ${selectedMonth === idx ? "active" : ""}`}
                onClick={() => {
                  onSelectPeriod(selectedYear, idx);
                  onCloseMonthDrawer();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {hasDemoData && (
        <div className="alert-banner warning" style={{ alignItems: "center", marginBottom: 10 }}>
          <IconAlert size={15} />
          <div style={{ flex: 1, fontSize: 12 }}>
            Sedang memakai data contoh.{" "}
            <button
              type="button"
              onClick={onClearDemoData}
              style={{ textDecoration: "underline", fontWeight: 700, color: "#fed7aa" }}
            >
              Hapus data contoh
            </button>{" "}
            kapan saja untuk mulai mencatat datamu.
          </div>
        </div>
      )}

      <form
        className="ai-quickbar"
        onSubmit={(e) => {
          e.preventDefault();
          const val = quickInput.trim();
          if (!val) {
            onNavigateTab("chat");
            return;
          }
          setQuickInput("");
          onQuickChatSubmit?.(val);
        }}
      >
        <span className="ai-quickbar-badge" aria-hidden="true">
          <IconSpark size={15} />
        </span>
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder='Catat atau tanya AI (mis. "kopi 25rb")'
          className="ai-quickbar-input"
          aria-label="Catat cepat atau tanya AI"
        />
        <button
          type="submit"
          className="ai-quickbar-send"
          aria-label="Kirim ke Catat AI"
          title="Proses dengan AI"
        >
          <IconSend size={15} />
        </button>
      </form>

      <div className="dashboard-grid">
        {/* LEFT COLUMN: Blok 1 (Hero Saldo + Alokasi) & Blok 2 (Unified 2x2 YCIS) */}
        <div className="dashboard-col">
          {/* BLOK 1: Hero Saldo Bersih + Proporsi Y = C + I + S + Conditional Inline Insight */}
          <section className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--text-muted)", fontWeight: 500 }}>
                Saldo Bersih · {MONTHS[selectedMonth]} {selectedYear}
                <button
                  type="button"
                  onClick={onOpenGuide}
                  aria-label="Panduan rumus Y = C + I + S"
                  title="Pelajari rumus Y = C + I + S"
                  style={{ display: "inline-flex", color: "var(--text-muted)", padding: 2 }}
                >
                  <IconHelp size={14} />
                </button>
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  fontSize: 11.5,
                  fontWeight: 700,
                  color: stats.balance >= 0 ? "var(--income)" : "var(--danger)",
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "currentColor",
                  }}
                />
                {stats.balance >= 0 ? "Surplus" : "Defisit"}
              </span>
            </div>

            <div
              className="num"
              style={{
                fontSize: "clamp(24px, 6.2vw, 28px)",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                marginTop: 4,
                color: stats.balance >= 0 ? "var(--text-primary)" : "var(--danger)",
              }}
            >
              {formatSignedRp(stats.balance, privacyMode)}
            </div>

            {barSegments.length > 0 ? (
              <>
                <div className="stacked-bar" style={{ marginTop: 14 }} aria-label="Proporsi Y = C + I + S">
                  {barSegments.map((seg) => (
                    <div
                      key={seg.id}
                      className="stacked-seg"
                      style={{ width: `${seg.widthPct}%`, background: seg.color }}
                      title={`${seg.label}: ${seg.pct}%`}
                    />
                  ))}
                </div>
                <div className="proportion-legend">
                  {barSegments.map((seg) => (
                    <span
                      key={seg.id}
                      className="num"
                      style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: seg.color,
                        }}
                      />
                      <span>
                        {seg.label} <strong style={{ color: "var(--text-primary)" }}>{seg.pct}%</strong>
                      </span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 10 }}>
                Belum ada transaksi tercatat di {MONTHS[selectedMonth]} {selectedYear}.
              </div>
            )}

            {insight && (
              <div className="inline-insight">
                <span style={{ color: "#a5b4fc", display: "inline-flex", marginTop: 2, flexShrink: 0 }}>
                  <IconSpark size={13} />
                </span>
                <span>{insight.text}</span>
              </div>
            )}
          </section>

          {/* BLOK 2: Unified 2x2 Y·C·S·I Surface */}
          <section className="unified-ycis" aria-label="Ringkasan Y = C + I + S">
            {[
              {
                label: "Pemasukan (Y)",
                value: stats.totalY,
                color: "var(--income)",
                filterType: "income",
                categoryId: "all",
                meta:
                  stats.countY > 0
                    ? `${stats.countY} transaksi`
                    : "Belum ada pemasukan",
              },
              {
                label: "Konsumsi (C)",
                value: stats.totalC,
                color: "var(--expense)",
                filterType: "expense",
                categoryId: "all",
                meta:
                  stats.totalY > 0
                    ? `${stats.consumptionRatio}% dari Y · ${stats.countC} transaksi`
                    : `${stats.countC} transaksi`,
              },
              {
                label: "Tabungan (S)",
                value: stats.totalS,
                color: "var(--saving)",
                filterType: "saving",
                categoryId: "all",
                meta:
                  stats.totalY > 0
                    ? `${stats.savingRatio}% dari Y · ${stats.countS} transaksi`
                    : `${stats.countS} transaksi`,
              },
              {
                label: "Investasi (I)",
                value: stats.totalI,
                color: "var(--invest)",
                filterType: "saving",
                categoryId: "investment",
                meta:
                  stats.totalY > 0
                    ? `${stats.investRatio}% dari Y · ${stats.countI} transaksi`
                    : `${stats.countI} transaksi`,
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className="unified-cell"
                onClick={() =>
                  onOpenFilteredHistory({
                    filterType: item.filterType,
                    categoryId: item.categoryId,
                  })
                }
                title={`Lihat riwayat ${item.label} bulan ${MONTHS[selectedMonth]}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11.5, color: "var(--text-secondary)" }}>
                  <span>{item.label}</span>
                  <span style={{ opacity: 0.5 }}>›</span>
                </div>
                <div
                  className="num"
                  style={{
                    fontSize: "clamp(14px, 3.8vw, 16px)",
                    fontWeight: 700,
                    color: item.color,
                    marginTop: 4,
                  }}
                >
                  {formatRp(item.value, privacyMode)}
                </div>
                <div className="num" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                  {item.meta}
                </div>
              </button>
            ))}
          </section>
        </div>

        {/* RIGHT COLUMN: Blok 3 (Target & Budget), Blok 4 (Transaksi Terbaru & Analitik) */}
        <div className="dashboard-col">
          {/* BLOK 3: Target Health Score + Budget Konsumsi dalam 1 Kartu */}
          <section className="card">
            {/* Row A: Health Score */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)" }}>
                  Health Score
                </span>
                <span className="num" style={{ fontSize: 12.5 }}>
                  <strong style={{ fontSize: 15, color: scoreColor }}>{stats.healthScore}%</strong>
                  <span style={{ color: "var(--text-muted)" }}> / target {healthTarget}%</span>
                </span>
              </div>

              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.min(stats.healthScore, 100)}%`, background: scoreFill }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 7, fontSize: 11 }}>
                <span style={{ color: "var(--text-muted)" }}>
                  Konsistensi 3 bulan:{" "}
                  <strong className="num" style={{ color: "var(--text-primary)" }}>
                    {consistency.metCount}/3
                  </strong>
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  {consistency.months.map((m) => (
                    <span
                      key={m.key}
                      className={`quiet-dot num ${m.met ? "met" : ""}`}
                      title={`${m.label} ${m.year}: ${m.hasIncome ? `${m.score}%` : "Belum ada pemasukan"}`}
                    >
                      <span className="dot" />
                      {m.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Row B: Budget Konsumsi (C) */}
            <div className="card-divider">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-primary)" }}>
                  Budget Konsumsi
                </span>
                {budgetStatus.hasBudget && (
                  <span
                    className="num"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: budgetStatus.over > 0 ? "var(--danger)" : "var(--income)",
                    }}
                  >
                    {budgetStatus.over > 0
                      ? `Lewat ${formatRp(budgetStatus.over, privacyMode)}`
                      : `Sisa ${formatRp(budgetStatus.left, privacyMode)}`}
                  </span>
                )}
              </div>

              {budgetStatus.hasBudget && !editingBudget ? (
                <>
                  <div className="progress-track" style={{ marginBottom: 7 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${budgetStatus.pct}%`,
                        background:
                          budgetStatus.status === "over"
                            ? "var(--danger)"
                            : budgetStatus.status === "warning"
                            ? "var(--warning)"
                            : "linear-gradient(90deg,#f97316,#fb923c)",
                      }}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className="num" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
                      {formatRp(stats.totalC, privacyMode)} dari {formatRp(cBudget, privacyMode)} (
                      {budgetStatus.rawPct}%)
                    </span>
                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setBudgetInput(formatThousandsInput(cBudget));
                          setEditingBudget(true);
                        }}
                        style={{ fontSize: 11.5, fontWeight: 600, color: "#c4b5fd" }}
                      >
                        Ubah
                      </button>
                      <button
                        type="button"
                        onClick={onClearBudget}
                        style={{ fontSize: 11.5, color: "var(--text-muted)" }}
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveBudget} style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(formatThousandsInput(e.target.value))}
                    placeholder="Masukkan target budget (Rp)"
                    className="input num"
                    style={{ flex: 1, padding: "8px 12px", fontSize: 13 }}
                    aria-label="Nominal budget konsumsi"
                  />
                  <button
                    type="submit"
                    className="btn-primary btn-sm"
                    style={{ width: "auto", minHeight: 38, padding: "0 14px" }}
                  >
                    Simpan
                  </button>
                  {editingBudget && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ width: "auto", minHeight: 38 }}
                      onClick={() => setEditingBudget(false)}
                    >
                      Batal
                    </button>
                  )}
                </form>
              )}

              {(!budgetStatus.hasBudget || editingBudget) &&
                (prevMonthBudget > 0 || defaultBudget > 0) && (
                  <div className="quick-chips" style={{ marginTop: 8 }}>
                    {prevMonthBudget > 0 && (
                      <button
                        type="button"
                        className="quick-chip num"
                        onClick={() => {
                          onSaveBudget(prevMonthBudget);
                          setEditingBudget(false);
                        }}
                      >
                        Pakai bulan lalu ({formatShort(prevMonthBudget, privacyMode)})
                      </button>
                    )}
                    {defaultBudget > 0 && defaultBudget !== prevMonthBudget && (
                      <button
                        type="button"
                        className="quick-chip num"
                        onClick={() => {
                          onSaveBudget(defaultBudget);
                          setEditingBudget(false);
                        }}
                      >
                        Pakai default ({formatShort(defaultBudget, privacyMode)})
                      </button>
                    )}
                  </div>
                )}
            </div>
          </section>

          {/* BLOK 4: Transaksi Terbaru or Empty State */}
          {transactions.length === 0 ? (
            <section className="card" style={{ textAlign: "center", padding: "24px 18px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>Belum ada transaksi</div>
              <div style={{ fontSize: 12.5, color: "var(--text-muted)", marginBottom: 16, lineHeight: 1.5 }}>
                Catat pemasukan, pengeluaran, atau tabungan pertamamu untuk melihat ringkasan di sini.
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: "auto", padding: "10px 18px" }}
                  onClick={() => onNavigateTab("chat")}
                >
                  Catat via AI
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ width: "auto", padding: "10px 16px" }}
                  onClick={() => onNavigateTab("form")}
                >
                  Catat Manual
                </button>
              </div>
              <button
                type="button"
                className="btn-ghost"
                style={{ marginTop: 10, fontSize: 12.5 }}
                onClick={onLoadDemoData}
              >
                Coba dengan Data Contoh
              </button>
            </section>
          ) : (
            recentMonthTxs.length > 0 && (
              <section className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>
                    Transaksi Terbaru
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenFilteredHistory({ filterType: "all", categoryId: "all" })
                    }
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 12,
                      fontWeight: 600,
                      color: "#c4b5fd",
                    }}
                  >
                    Lihat semua <IconArrowRight size={13} />
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  {recentMonthTxs.map((tx) => {
                    const cat = getCat(tx.categoryId);
                    const isSaving = tx.type === "saving";
                    const color =
                      tx.type === "income"
                        ? "var(--income)"
                        : isSaving
                        ? "var(--saving)"
                        : "var(--expense)";
                    const prefix = tx.type === "income" ? "+" : isSaving ? "→ " : "-";

                    return (
                      <button
                        key={tx.id}
                        type="button"
                        className="recent-row"
                        onClick={() => onEditTransaction(tx)}
                        title="Ketuk untuk mengedit transaksi"
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
                          <span className="tx-emoji" style={{ width: 32, height: 32, fontSize: 14 }}>
                            {cat.emoji}
                          </span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="truncate" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>
                              {tx.note || cat.label}
                            </div>
                            <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                              {cat.label} · {formatDateHuman(tx.date)}
                            </div>
                          </div>
                        </div>
                        <span className="num" style={{ fontSize: 12.5, fontWeight: 700, color, flexShrink: 0 }}>
                          {prefix}
                          {formatRp(tx.amount, privacyMode)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )
          )}

          {/* Secondary Analytics Toggle Strip (Progressive Disclosure) */}
          {transactions.length > 0 && (
            <>
              <div className="analytics-pills" role="group" aria-label="Analitik & laporan tambahan">
                {ANALYTIC_TABS.filter(
                  (t) =>
                    (t.id !== "top" || catBreakdown.length > 0) &&
                    (t.id !== "allocation" || pieData.length > 0)
                ).map((tab) => {
                  const active = isOpen(tab.id);
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`analytics-pill ${active ? "active" : ""}`}
                      aria-expanded={active}
                      onClick={() => toggleSection(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <span
                        style={{
                          display: "inline-flex",
                          transform: active ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 0.16s ease",
                        }}
                      >
                        <IconChevronDown size={13} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {isOpen("cashflow") && (
                <section className="card fade">
                  <div className="card-title" style={{ marginBottom: 2 }}>
                    Tren Arus Kas
                  </div>
                  <div className="card-subtitle" style={{ marginBottom: 10 }}>
                    Ketuk bulan pada grafik untuk berpindah periode
                  </div>
                  <CashflowBarChart
                    rolling6Data={rolling6Data}
                    yearlyData={yearlyData}
                    selectedYear={selectedYear}
                    selectedMonth={selectedMonth}
                    onSelectPeriod={onSelectPeriod}
                    privacyMode={privacyMode}
                  />
                </section>
              )}

              {isOpen("top") && catBreakdown.length > 0 && (
                <section className="card fade">
                  <div className="card-title" style={{ marginBottom: 2 }}>
                    Pengeluaran Terbesar
                  </div>
                  <div className="card-subtitle" style={{ marginBottom: 10 }}>
                    {MONTHS[selectedMonth]} {selectedYear} · ketuk untuk lihat riwayat
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {catBreakdown.slice(0, 8).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          onOpenFilteredHistory({
                            filterType: "expense",
                            categoryId: cat.id,
                          })
                        }
                        style={{ width: "100%", textAlign: "left", padding: "3px 2px" }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                          <span style={{ fontSize: 12.5, color: "var(--text-primary)" }}>
                            {cat.emoji} {cat.label}
                          </span>
                          <span className="num" style={{ fontSize: 12, fontWeight: 700, color: "var(--expense)" }}>
                            {formatShort(cat.total, privacyMode)}{" "}
                            <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontWeight: 500 }}>
                              ({cat.pct}%)
                            </span>
                          </span>
                        </div>
                        <div className="progress-track" style={{ height: 4 }}>
                          <div
                            className="progress-fill"
                            style={{
                              width: `${Math.min((cat.total / Math.max(stats.totalC, 1)) * 100, 100)}%`,
                              background: "linear-gradient(90deg,#f97316,#fb923c)",
                            }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {isOpen("allocation") && pieData.length > 0 && (
                <section className="card fade">
                  <div className="card-title" style={{ marginBottom: 2 }}>
                    Alokasi Dana
                  </div>
                  <div className="card-subtitle" style={{ marginBottom: 10 }}>
                    {MONTHS[selectedMonth]} {selectedYear}
                  </div>
                  <AllocationDonut data={pieData} privacyMode={privacyMode} />
                </section>
              )}

              {isOpen("export") && (
                <section className="card fade">
                  <div className="card-title" style={{ marginBottom: 2 }}>
                    Ekspor & Backup
                  </div>
                  <div className="card-subtitle" style={{ marginBottom: 10 }}>
                    Unduh CSV, cetak laporan PDF, atau simpan backup JSON
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <button type="button" className="btn-secondary" onClick={onExportCSVMonth}>
                      <IconDownload size={15} /> CSV {MONTHS[selectedMonth]}
                    </button>
                    <button type="button" className="btn-secondary" onClick={onExportCSVAll}>
                      <IconDownload size={15} /> CSV Semua
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ marginTop: 8 }}
                    onClick={onPrintReport}
                  >
                    <IconPrinter size={16} /> Cetak / Simpan PDF ({MONTHS[selectedMonth]})
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ marginTop: 8 }}
                    onClick={onBackupJSON}
                  >
                    <IconCloud size={16} /> Backup JSON (Drive / Unduh)
                  </button>
                </section>
              )}
            </>
          )}

          {/* Quiet bottom backup reminder (when >= 10 txs & overdue) */}
          {showBackupNudge && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "6px 8px",
                fontSize: 11.5,
                color: "var(--text-muted)",
              }}
            >
              <span>
                Data tersimpan lokal di browser.{" "}
                <button
                  type="button"
                  onClick={onBackupJSON}
                  style={{ color: "#c4b5fd", fontWeight: 600, textDecoration: "underline" }}
                >
                  Backup JSON
                </button>
              </span>
              <button
                type="button"
                onClick={() => setBackupNudgeDismissed(true)}
                aria-label="Tutup pengingat backup"
                style={{ color: "var(--text-muted)", padding: 4 }}
              >
                <IconClose size={13} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
