import { useMemo, useState } from "react";
import { IconAlert, IconChevronDown, IconChevronLeft } from "../components/Icons.jsx";
import {
  CATEGORIES,
  DEFAULT_CATEGORY_BY_TYPE,
  getCat,
} from "../constants/categories.js";
import { isValidDateStr, shiftDaysStr, todayStr } from "../utils/date.js";
import { checkTransactionAnomaly, getQuickTemplates } from "../utils/finance.js";
import {
  formatShort,
  formatThousandsInput,
  parseAmountInput,
} from "../utils/format.js";

const QUICK_ADD_AMOUNTS = [10_000, 25_000, 50_000, 100_000, 500_000];
const PRIMARY_EXPENSE_IDS = [
  "food",
  "transport",
  "utilities",
  "shopping",
  "entertainment",
  "cicilan",
];

export function FormTab({
  transactions = [],
  form,
  editId,
  onChangeForm,
  onSubmit,
  onCancelEdit,
  onBack,
}) {
  const [errorMsg, setErrorMsg] = useState("");
  const [anomalyWarning, setAnomalyWarning] = useState("");
  const [showAllCats, setShowAllCats] = useState(false);

  const currentType =
    form.type === "income" || form.type === "saving" ? form.type : "expense";
  const allCategoryList = CATEGORIES[currentType];

  const templates = useMemo(
    () => (editId ? [] : getQuickTemplates(transactions, 4)),
    [transactions, editId]
  );

  const visibleCategories = useMemo(() => {
    if (currentType !== "expense" || showAllCats) return allCategoryList;
    return allCategoryList.filter(
      (cat) => PRIMARY_EXPENSE_IDS.includes(cat.id) || cat.id === form.categoryId
    );
  }, [allCategoryList, currentType, form.categoryId, showAllCats]);

  const handleTypeChange = (nextType) => {
    setErrorMsg("");
    setAnomalyWarning("");
    setShowAllCats(false);
    onChangeForm((prev) => ({
      ...prev,
      type: nextType,
      categoryId: DEFAULT_CATEGORY_BY_TYPE[nextType],
    }));
  };

  const handleAmountChange = (raw) => {
    setErrorMsg("");
    setAnomalyWarning("");
    onChangeForm((prev) => ({
      ...prev,
      amount: formatThousandsInput(raw),
    }));
  };

  const handleAddChip = (delta) => {
    setErrorMsg("");
    setAnomalyWarning("");
    const current = parseAmountInput(form.amount);
    onChangeForm((prev) => ({
      ...prev,
      amount: formatThousandsInput(current + delta),
    }));
  };

  const handleApplyTemplate = (tpl) => {
    setErrorMsg("");
    setAnomalyWarning("");
    onChangeForm((prev) => ({
      ...prev,
      type: tpl.type,
      categoryId: tpl.categoryId,
      amount: formatThousandsInput(tpl.amount),
      note: tpl.note,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const amount = parseAmountInput(form.amount);
    if (amount <= 0) {
      setErrorMsg("Masukkan nominal lebih dari Rp 0.");
      return;
    }
    if (!isValidDateStr(form.date)) {
      setErrorMsg("Pilih tanggal transaksi yang valid.");
      return;
    }

    const payload = {
      type: currentType,
      categoryId: form.categoryId,
      amount,
      note: (form.note || "").trim(),
      date: form.date,
    };

    const anomaly = checkTransactionAnomaly(payload);
    if (anomaly && anomalyWarning !== anomaly) {
      setAnomalyWarning(anomaly);
      return;
    }

    setErrorMsg("");
    setAnomalyWarning("");
    onSubmit(payload);
  };

  const today = todayStr();
  const yesterday = shiftDaysStr(-1);

  return (
    <div className="fade">
      {onBack && (
        <div className="back-bar">
          <button
            type="button"
            className="back-btn"
            onClick={() => {
              setErrorMsg("");
              setAnomalyWarning("");
              onBack();
            }}
          >
            <IconChevronLeft size={14} /> Kembali
          </button>
          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
            {editId ? "Mode Edit Transaksi" : "Input Manual"}
          </span>
        </div>
      )}

      {templates.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6 }}>
            Catat cepat dari riwayat
          </div>
          <div className="quick-chips-scroll">
            {templates.map((tpl, idx) => {
              const cat = getCat(tpl.categoryId);
              return (
                <button
                  key={`${tpl.categoryId}-${tpl.amount}-${idx}`}
                  type="button"
                  className="quick-chip num"
                  onClick={() => handleApplyTemplate(tpl)}
                  title={`Isi ${tpl.note} (${formatShort(tpl.amount)})`}
                >
                  {cat.emoji} {tpl.note} · {formatShort(tpl.amount)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form className="card" onSubmit={handleSubmit}>
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
          {editId ? "Edit Transaksi" : "Catat Manual"}
        </div>

        <label className="field-label">Tipe Transaksi</label>
        <div className="segment-row" style={{ marginBottom: currentType === "saving" ? 8 : 12 }}>
          {[
            ["income", "Pemasukan"],
            ["expense", "Pengeluaran"],
            ["saving", "Tabungan"],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              className={`segment-btn ${currentType === val ? "active" : ""}`}
              onClick={() => handleTypeChange(val)}
            >
              {label}
            </button>
          ))}
        </div>

        {currentType === "saving" && (
          <div style={{ fontSize: 11.5, color: "var(--saving)", marginBottom: 12 }}>
            Tabungan & investasi tetap milikmu — hanya dipisahkan dari saldo belanja.
          </div>
        )}

        <label htmlFor="tx-amount" className="field-label">
          Nominal (Rp)
        </label>
        <input
          id="tx-amount"
          type="text"
          inputMode="numeric"
          value={form.amount}
          onChange={(e) => handleAmountChange(e.target.value)}
          placeholder="0"
          className="input num"
          style={{ fontSize: 21, fontWeight: 700, marginBottom: 8 }}
        />

        <div className="quick-chips" style={{ marginBottom: 12 }}>
          {QUICK_ADD_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              className="quick-chip num"
              onClick={() => handleAddChip(amt)}
            >
              +{amt >= 1000 ? `${amt / 1000}rb` : amt}
            </button>
          ))}
          {form.amount && (
            <button
              type="button"
              className="quick-chip"
              onClick={() => {
                setAnomalyWarning("");
                onChangeForm((prev) => ({ ...prev, amount: "" }));
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <label className="field-label" style={{ marginBottom: 0 }}>
            Kategori
          </label>
          {currentType === "expense" && (
            <button
              type="button"
              onClick={() => setShowAllCats((v) => !v)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 11,
                fontWeight: 600,
                color: "#c4b5fd",
              }}
            >
              <span>{showAllCats ? "Ringkas" : `Semua (${allCategoryList.length})`}</span>
              <span
                style={{
                  display: "inline-flex",
                  transform: showAllCats ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 0.16s ease",
                }}
              >
                <IconChevronDown size={12} />
              </span>
            </button>
          )}
        </div>

        <div className="cat-grid" style={{ marginBottom: 12 }}>
          {visibleCategories.map((cat) => {
            const active = form.categoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`cat-chip ${active ? "active" : ""}`}
                onClick={() => onChangeForm((prev) => ({ ...prev, categoryId: cat.id }))}
              >
                <span style={{ fontSize: 15, flexShrink: 0 }}>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <label htmlFor="tx-note" className="field-label">
          Catatan
        </label>
        <input
          id="tx-note"
          type="text"
          value={form.note}
          onChange={(e) => onChangeForm((prev) => ({ ...prev, note: e.target.value }))}
          placeholder="Opsional (mis. Makan siang di kantin)"
          className="input"
          style={{ marginBottom: 12 }}
        />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <label htmlFor="tx-date" className="field-label" style={{ marginBottom: 0 }}>
            Tanggal
          </label>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="quick-chip"
              style={{
                minHeight: 26,
                borderColor: form.date === today ? "var(--brand)" : undefined,
                color: form.date === today ? "var(--text-primary)" : undefined,
              }}
              onClick={() => {
                setAnomalyWarning("");
                onChangeForm((prev) => ({ ...prev, date: today }));
              }}
            >
              Hari ini
            </button>
            <button
              type="button"
              className="quick-chip"
              style={{
                minHeight: 26,
                borderColor: form.date === yesterday ? "var(--brand)" : undefined,
                color: form.date === yesterday ? "var(--text-primary)" : undefined,
              }}
              onClick={() => {
                setAnomalyWarning("");
                onChangeForm((prev) => ({ ...prev, date: yesterday }));
              }}
            >
              Kemarin
            </button>
          </div>
        </div>
        <input
          id="tx-date"
          type="date"
          value={form.date}
          onChange={(e) => {
            setErrorMsg("");
            setAnomalyWarning("");
            onChangeForm((prev) => ({ ...prev, date: e.target.value }));
          }}
          className="input num"
          style={{ marginBottom: errorMsg || anomalyWarning ? 10 : 14 }}
        />

        {errorMsg && (
          <div style={{ fontSize: 12, color: "var(--danger)", marginBottom: 12 }}>{errorMsg}</div>
        )}

        {anomalyWarning && (
          <div className="alert-banner warning" style={{ marginBottom: 12 }}>
            <IconAlert size={15} />
            <span style={{ flex: 1 }}>
              {anomalyWarning} Klik tombol di bawah sekali lagi untuk menyimpan.
            </span>
          </div>
        )}

        <button type="submit" className="btn-primary">
          {anomalyWarning
            ? "Ya, Tetap Simpan"
            : editId
            ? "Simpan Perubahan"
            : "Simpan Transaksi"}
        </button>

        {editId && (
          <button
            type="button"
            className="btn-ghost"
            style={{ marginTop: 8 }}
            onClick={() => {
              setErrorMsg("");
              setAnomalyWarning("");
              onCancelEdit();
            }}
          >
            Batal Edit
          </button>
        )}
      </form>
    </div>
  );
}
