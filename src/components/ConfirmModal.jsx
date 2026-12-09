import { useEffect, useRef } from "react";
import { useDialogFocus } from "../hooks/useDialogFocus.js";

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Lanjut",
  cancelLabel = "Batal",
  altLabel = null,
  danger = false,
  onConfirm,
  onAlt,
  onCancel,
}) {
  const cardRef = useRef(null);
  useDialogFocus(cardRef, open, onCancel);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onCancel?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel?.();
      }}
    >
      <div className="modal-card fade" ref={cardRef} tabIndex={-1}>
        <div id="modal-title" style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
          {title}
        </div>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-secondary)",
            lineHeight: 1.55,
            marginBottom: 16,
            whiteSpace: "pre-line",
          }}
        >
          {message}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {altLabel && onAlt && (
            <button type="button" className="btn-primary" onClick={onAlt}>
              {altLabel}
            </button>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={onCancel}>
              {cancelLabel}
            </button>
            <button
              type="button"
              className={
                danger
                  ? "btn-danger-outline"
                  : altLabel
                  ? "btn-secondary"
                  : "btn-primary"
              }
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
