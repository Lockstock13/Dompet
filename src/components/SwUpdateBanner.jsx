import { useEffect, useState } from "react";

export function SwUpdateBanner() {
  const [registration, setRegistration] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onUpdate = (e) => {
      if (e?.detail?.registration) {
        setRegistration(e.detail.registration);
        setDismissed(false);
      }
    };
    window.addEventListener("dompet:sw-update", onUpdate);
    return () => window.removeEventListener("dompet:sw-update", onUpdate);
  }, []);

  if (!registration || dismissed) return null;

  const handleRefresh = () => {
    const waiting = registration?.waiting;
    let reloaded = false;
    const doReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    if (waiting) {
      const onControllerChange = () => {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
        doReload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      waiting.postMessage({ type: "SKIP_WAITING" });
      setTimeout(doReload, 1200);
    } else {
      doReload();
    }
  };

  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: 12,
        right: 12,
        bottom: "calc(76px + env(safe-area-inset-bottom))",
        maxWidth: 456,
        margin: "0 auto",
        zIndex: 70,
        background: "rgba(23, 23, 38, 0.98)",
        border: "1px solid rgba(99, 102, 241, 0.45)",
        borderRadius: 14,
        padding: 12,
        boxShadow: "0 12px 30px rgba(0, 0, 0, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      <div style={{ fontSize: 12.5, lineHeight: 1.4, color: "var(--text-primary)" }}>
        Pembaruan aplikasi tersedia. Muat ulang untuk versi terbaru.
      </div>
      <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
        <button
          type="button"
          className="btn-ghost btn-sm"
          style={{ width: "auto" }}
          onClick={() => setDismissed(true)}
        >
          Nanti
        </button>
        <button
          type="button"
          className="btn-primary btn-sm"
          style={{ width: "auto" }}
          onClick={handleRefresh}
        >
          Muat Ulang
        </button>
      </div>
    </div>
  );
}
