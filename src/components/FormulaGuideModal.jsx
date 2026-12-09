import { useEffect, useRef } from "react";
import { IconClose } from "./Icons.jsx";
import { useDialogFocus } from "../hooks/useDialogFocus.js";

export function FormulaGuideModal({ open, onClose }) {
  const cardRef = useRef(null);
  useDialogFocus(cardRef, open, onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="modal-card fade" style={{ maxWidth: 420 }} ref={cardRef} tabIndex={-1}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 id="guide-title" style={{ fontSize: 15, fontWeight: 800 }}>
            Cara Kerja dompet. (Y = C + I + S)
          </h2>
          <button
            type="button"
            className="btn-icon"
            style={{ minWidth: 34, minHeight: 34 }}
            onClick={onClose}
            aria-label="Tutup panduan"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 12.5, lineHeight: 1.55, color: "var(--text-secondary)" }}>
          <div style={{ padding: 10, borderRadius: 12, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
            <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: 3 }}>
              1. Rumus Y = C + I + S
            </div>
            Setiap pemasukan (<strong>Y</strong>) dibagi menjadi pengeluaran konsumsi (<strong>C</strong>), investasi (<strong>I</strong>), dan tabungan (<strong>S</strong>).
          </div>

          <div style={{ padding: 10, borderRadius: 12, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
            <div style={{ fontWeight: 700, color: "var(--saving)", marginBottom: 3 }}>
              2. Tabungan bukan uang hilang
            </div>
            Saat kamu mencatat Tabungan atau Investasi (bertanda <strong style={{ color: "var(--saving)" }}>→</strong>), uang tersebut tetap milikmu — hanya dipisahkan dari <strong>Saldo Bersih</strong> agar kamu tahu sisa uang yang aman dibelanjakan.
          </div>

          <div style={{ padding: 10, borderRadius: 12, background: "var(--bg-input)", border: "1px solid var(--border-subtle)" }}>
            <div style={{ fontWeight: 700, color: "var(--income)", marginBottom: 3 }}>
              3. Financial Health Score
            </div>
            Menunjukkan berapa persen pemasukan bulan ini yang berhasil disisihkan ke Tabungan + Investasi (standar sehat umum: minimal 20%).
          </div>
        </div>

        <button
          type="button"
          className="btn-primary"
          style={{ marginTop: 14 }}
          onClick={onClose}
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}
