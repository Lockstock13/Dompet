import { IconClose } from "./Icons.jsx";

export function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  return (
    <div className="toast-container" role="status" aria-live="polite">
      <div className={`toast ${toast.tone || "info"}`}>
        <span style={{ lineHeight: 1.4, flex: 1 }}>{toast.message}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.onAction();
                onDismiss();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            className="btn-icon"
            style={{ minWidth: 32, minHeight: 32 }}
            onClick={onDismiss}
            aria-label="Tutup notifikasi"
          >
            <IconClose size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
