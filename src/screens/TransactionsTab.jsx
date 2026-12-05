import { useEffect, useState } from "react";
import {
  IconClose,
  IconCopy,
  IconEdit,
  IconSearch,
  IconTrash,
} from "../components/Icons.jsx";
import { ALL_CATS, CATEGORIES, MONTHS, getCat } from "../constants/categories.js";
import { compareTxDesc, formatDateHuman } from "../utils/date.js";
import { compareAmountDesc, filterTransactions } from "../utils/finance.js";
import { formatRp, formatShort, formatSignedRp } from "../utils/format.js";

const PAGE_SIZE = 40;

function groupByDate(list) {
  const groups = [];
  let currentGroup = null;

  for (const tx of list) {
    if (!currentGroup || currentGroup.date !== tx.date) {
      currentGroup = { date: tx.date, items: [], net: 0 };
      groups.push(currentGroup);
    }
    currentGroup.items.push(tx);
    currentGroup.net += tx.type === "income" ? tx.amount : -tx.amount;
  }

  return groups;
}

export function TransactionsTab({
  transactions,
  selectedYear,
  selectedMonth,
  privacyMode,
  search,
  onChangeSearch,
  filterType,
  onChangeFilterType,
  filterCategoryId,
  onChangeFilterCategoryId,
  onlySelectedMonth,
  onToggleSelectedMonth,
  onEdit,
  onDuplicate,
  onDelete,
}) {
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [sortBy, setSortBy] = useState("date");
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    setExpandedId(null);
  }, [search, filterType, filterCategoryId, onlySelectedMonth, selectedYear, selectedMonth, sortBy]);

  const comparator = sortBy === "amount" ? compareAmountDesc : compareTxDesc;

  const filtered = filterTransactions(
    transactions,
    {
      filterType,
      search,
      categoryId: filterCategoryId,
      onlySelectedMonth,
      year: selectedYear,
      monthIndex: selectedMonth,
    },
    comparator
  );

  const visibleTxs = filtered.slice(0, visibleLimit);
  const grouped = sortBy === "date" ? groupByDate(visibleTxs) : null;
  const remainingCount = Math.max(filtered.length - visibleTxs.length, 0);

  let totalIn = 0;
  let totalOut = 0;
  for (const tx of filtered) {
    if (tx.type === "income") totalIn += tx.amount;
    else totalOut += tx.amount;
  }
  const netSum = totalIn - totalOut;

  const categoryChoices =
    filterType === "income"
      ? CATEGORIES.income
      : filterType === "expense"
      ? CATEGORIES.expense
      : filterType === "saving"
      ? CATEGORIES.saving
      : ALL_CATS;

  const renderTxCard = (tx, showDateInSub = false) => {
    const cat = getCat(tx.categoryId);
    const expanded = expandedId === tx.id;
    const isSaving = tx.type === "saving";
    const color =
      tx.type === "income"
        ? "var(--income)"
        : isSaving
        ? "var(--saving)"
        : "var(--expense)";
    const prefix = tx.type === "income" ? "+" : isSaving ? "→ " : "-";

    return (
      <div key={tx.id} className={`tx-card ${expanded ? "expanded" : ""}`}>
        <button
          type="button"
          className="tx-row-btn"
          onClick={() => setExpandedId((prev) => (prev === tx.id ? null : tx.id))}
          aria-expanded={expanded}
        >
          <div className="tx-left">
            <div className="tx-emoji">{cat.emoji}</div>
            <div className="tx-meta">
              <div className="tx-note truncate">{tx.note || cat.label}</div>
              <div className="tx-sub">
                {cat.label}
                {isSaving ? " · Disisihkan" : ""}
                {showDateInSub ? ` · ${formatDateHuman(tx.date)}` : ""}
              </div>
            </div>
          </div>

          <div
            className="tx-amount num"
            style={{ color }}
            title={isSaving ? "Disisihkan (Tabungan/Investasi tetap milikmu)" : undefined}
          >
            {prefix}
            {formatRp(tx.amount, privacyMode)}
          </div>
        </button>

        {expanded && (
          <div className="tx-actions-bar">
            <button
              type="button"
              className="tx-action-btn"
              onClick={() => onEdit(tx)}
            >
              <IconEdit size={13} /> Edit
            </button>
            <button
              type="button"
              className="tx-action-btn"
              onClick={() => {
                onDuplicate(tx);
                setExpandedId(null);
              }}
            >
              <IconCopy size={13} /> Duplikat Hari Ini
            </button>
            <button
              type="button"
              className="tx-action-btn danger"
              onClick={() => {
                onDelete(tx);
                setExpandedId(null);
              }}
            >
              <IconTrash size={13} /> Hapus
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fade">
      {/* Search + Period toggle */}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <div className="input-wrap" style={{ flex: 1 }}>
          <span
            style={{
              position: "absolute",
              left: 12,
              display: "inline-flex",
              color: "var(--text-muted)",
              pointerEvents: "none",
            }}
          >
            <IconSearch size={15} />
          </span>
          <input
            value={search}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Cari catatan atau kategori..."
            className="input"
            style={{ paddingLeft: 36, paddingRight: search ? 40 : 12 }}
            aria-label="Cari transaksi"
          />
          {search && (
            <button
              type="button"
              className="input-addon-btn"
              onClick={() => onChangeSearch("")}
              aria-label="Hapus pencarian"
            >
              <IconClose size={14} />
            </button>
          )}
        </div>

        <button
          type="button"
          className={`segment-btn ${onlySelectedMonth ? "active" : ""}`}
          style={{ flex: "none", padding: "0 12px", whiteSpace: "nowrap" }}
          onClick={() => onToggleSelectedMonth(!onlySelectedMonth)}
          title="Filter ke bulan yang aktif di Dashboard"
        >
          {onlySelectedMonth ? `${MONTHS[selectedMonth]} ${selectedYear}` : "Semua Periode"}
        </button>
      </div>

      {/* Type filter pills */}
      <div className="segment-row" style={{ marginBottom: 8 }}>
        {[
          ["all", "Semua"],
          ["income", "Pemasukan"],
          ["expense", "Pengeluaran"],
          ["saving", "Tabungan"],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`segment-btn ${filterType === val ? "active" : ""}`}
            style={{ minHeight: 36, fontSize: 11.5 }}
            onClick={() => {
              onChangeFilterType(val);
              if (filterCategoryId !== "all") onChangeFilterCategoryId("all");
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Category Picker & Sort Switcher */}
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <select
          value={filterCategoryId}
          onChange={(e) => onChangeFilterCategoryId(e.target.value)}
          className="input"
          style={{ flex: 1, padding: "8px 10px", fontSize: 12 }}
          aria-label="Filter kategori"
        >
          <option value="all">Semua Kategori</option>
          {categoryChoices.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.emoji} {cat.label}
            </option>
          ))}
        </select>

        <div
          style={{
            display: "inline-flex",
            background: "var(--bg-input)",
            border: "1px solid var(--border-strong)",
            borderRadius: 12,
            padding: 2,
            flexShrink: 0,
          }}
        >
          {[
            ["date", "Terbaru"],
            ["amount", "Terbesar"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSortBy(id)}
              style={{
                padding: "0 10px",
                minHeight: 32,
                borderRadius: 9,
                fontSize: 11.5,
                fontWeight: 600,
                background: sortBy === id ? "var(--brand-gradient)" : "transparent",
                color: sortBy === id ? "#ffffff" : "var(--text-muted)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary bar with Masuk / Keluar / Saldo bersih */}
      {filtered.length > 0 && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 6,
            fontSize: 11.5,
            color: "var(--text-muted)",
            padding: "0 4px 6px",
          }}
        >
          <span className="num">
            {filtered.length} transaksi ·{" "}
            <span style={{ color: "var(--income)" }}>+{formatShort(totalIn, privacyMode)}</span> ·{" "}
            <span style={{ color: "var(--expense)" }}>-{formatShort(totalOut, privacyMode)}</span>
          </span>
          <span className="num">
            Saldo bersih:{" "}
            <strong style={{ color: netSum >= 0 ? "var(--income)" : "var(--expense)" }}>
              {formatSignedRp(netSum, privacyMode)}
            </strong>
          </span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div
          className="card"
          style={{ textAlign: "center", padding: "34px 16px", color: "var(--text-muted)", fontSize: 13 }}
        >
          Belum ada transaksi yang sesuai dengan filter ini.
        </div>
      ) : grouped ? (
        <>
          {grouped.map((group) => (
            <div key={group.date}>
              <div className="tx-group-header">
                <span>{formatDateHuman(group.date)}</span>
                <span
                  className="num"
                  style={{
                    fontSize: 11,
                    color: group.net >= 0 ? "var(--income)" : "var(--text-muted)",
                  }}
                >
                  {formatSignedRp(group.net, privacyMode)}
                </span>
              </div>
              {group.items.map((tx) => renderTxCard(tx, false))}
            </div>
          ))}

          {remainingCount > 0 && (
            <button
              type="button"
              className="btn-secondary"
              style={{ marginTop: 4 }}
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            >
              Muat lebih banyak ({remainingCount} tersisa)
            </button>
          )}
        </>
      ) : (
        <>
          {visibleTxs.map((tx) => renderTxCard(tx, true))}
          {remainingCount > 0 && (
            <button
              type="button"
              className="btn-secondary"
              style={{ marginTop: 4 }}
              onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            >
              Muat lebih banyak ({remainingCount} tersisa)
            </button>
          )}
        </>
      )}
    </div>
  );
}
