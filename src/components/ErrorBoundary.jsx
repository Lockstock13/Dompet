import React from "react";
import { loadAllBudgetsFromStorage, loadSettingsFromStorage, loadTransactionsFromStorage } from "../services/storage.js";
import { buildBackupPayload, downloadText, buildBackupFilename } from "../utils/export.js";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: String(error?.message || error || "Terjadi kesalahan pada aplikasi."),
    };
  }

  handleEmergencyBackup = () => {
    try {
      const { transactions } = loadTransactionsFromStorage();
      const { geminiModel, healthTarget, defaultBudget } = loadSettingsFromStorage();
      const payload = buildBackupPayload({
        transactions,
        geminiModel,
        healthTarget,
        defaultBudget,
        budgets: loadAllBudgetsFromStorage(),
      });
      downloadText(
        buildBackupFilename(),
        JSON.stringify(payload, null, 2),
        "application/json;charset=utf-8"
      );
    } catch {
      // Fallback: dump raw storage keys
      const raw = localStorage.getItem("dompet_transactions") || "[]";
      downloadText("dompet-emergency-raw.json", raw, "application/json;charset=utf-8");
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="onboarding-shell">
        <div className="card" style={{ marginTop: 48 }}>
          <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 8 }}>
            Terjadi kendala tampilan
          </div>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 14 }}>
            Data transaksimu tetap aman di browser. Unduh backup JSON terlebih dahulu sebelum memuat ulang aplikasi.
          </p>
          <div
            style={{
              fontSize: 11.5,
              fontFamily: "monospace",
              color: "var(--danger)",
              background: "var(--bg-input)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 10,
              padding: 10,
              marginBottom: 14,
              wordBreak: "break-word",
            }}
          >
            {this.state.errorMessage}
          </div>
          <button
            type="button"
            className="btn-secondary"
            style={{ marginBottom: 8 }}
            onClick={this.handleEmergencyBackup}
          >
            Backup Data JSON
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => window.location.reload()}
          >
            Muat Ulang Aplikasi
          </button>
        </div>
      </main>
    );
  }
}
