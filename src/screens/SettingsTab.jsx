import { useEffect, useRef, useState } from "react";
import {
  IconCloud,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconPrinter,
  IconSpark,
  IconTrash,
  IconUpload,
} from "../components/Icons.jsx";
import {
  GEMINI_MODELS,
  MAX_HEALTH_TARGET,
  MIN_HEALTH_TARGET,
  MONTHS,
} from "../constants/categories.js";
import { describeGeminiError, testGeminiConnection } from "../services/geminiParser.js";
import {
  loadAllBudgetsFromStorage,
  loadLastGeminiTest,
  saveLastGeminiTest,
} from "../services/storage.js";
import { parseBackupObject, parseCSVTransactions } from "../utils/export.js";
import { formatThousandsInput, maskApiKey, parseAmountInput } from "../utils/format.js";
import { APP_VERSION } from "../constants/categories.js";

function formatBackupStatus(lastBackupAt) {
  if (!lastBackupAt) return "Belum pernah backup JSON";
  const ts = Date.parse(lastBackupAt);
  if (!Number.isFinite(ts)) return "Belum pernah backup JSON";
  const days = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24));
  if (days <= 0) return "Terakhir backup: hari ini";
  if (days === 1) return "Terakhir backup: kemarin";
  return `Terakhir backup: ${days} hari lalu`;
}

function formatTestTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return d.toLocaleString();
  }
}

export function SettingsTab({
  geminiKey,
  geminiModel,
  healthTarget,
  defaultBudget,
  privacyOnLaunch,
  startTab = "chat",
  lastBackupAt,
  transactionsCount,
  selectedMonth,
  onSaveKey,
  onRemoveKey,
  onSaveModel,
  onSaveHealthTarget,
  onSaveDefaultBudget,
  onTogglePrivacyOnLaunch,
  onSaveStartTab,
  onExportCSVMonth,
  onExportCSVAll,
  onPrintReport,
  onBackupJSON,
  onRequestRestore,
  onRequestImportCSV,
  onRequestResetAll,
  onNotify,
}) {
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [lastTest, setLastTest] = useState(() => loadLastGeminiTest());
  const [copyState, setCopyState] = useState("");
  const [budgetDraft, setBudgetDraft] = useState(() =>
    defaultBudget > 0 ? formatThousandsInput(defaultBudget) : ""
  );
  const fileInputRef = useRef(null);
  const csvInputRef = useRef(null);

  useEffect(() => {
    setBudgetDraft(defaultBudget > 0 ? formatThousandsInput(defaultBudget) : "");
  }, [defaultBudget]);

  const budgetsCount = Object.keys(loadAllBudgetsFromStorage()).length;

  const modelList = GEMINI_MODELS.some((m) => m.id === geminiModel)
    ? GEMINI_MODELS
    : [{ id: geminiModel, label: `${geminiModel} (Custom)` }, ...GEMINI_MODELS];

  const handleSaveKey = (e) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    onSaveKey(keyInput);
    setKeyInput("");
    onNotify({ message: "API key Gemini tersimpan.", tone: "success" });
  };

  const handleTestKey = async () => {
    const keyToTest = keyInput.trim() || geminiKey;
    if (!keyToTest) {
      onNotify({ message: "Masukkan API key terlebih dahulu untuk diuji.", tone: "warning" });
      return;
    }
    setTestingKey(true);
    setCopyState("");
    const testedAt = new Date().toISOString();
    try {
      await testGeminiConnection({ apiKey: keyToTest, model: geminiModel });
      const result = saveLastGeminiTest({
        ok: true,
        at: testedAt,
        model: geminiModel,
        message: "Koneksi berhasil.",
      });
      setLastTest(result);
      onNotify({ message: `Koneksi ${geminiModel} berhasil.`, tone: "success" });
    } catch (err) {
      const info = describeGeminiError(err, geminiModel);
      const result = saveLastGeminiTest({
        ok: false,
        at: testedAt,
        model: geminiModel,
        message: `${info.message}\n${info.hint}`,
      });
      setLastTest(result);
      onNotify({
        message: `Uji koneksi gagal: ${info.message} — ${info.hint}`,
        tone: "danger",
        duration: 10000,
      });
    } finally {
      setTestingKey(false);
    }
  };

  const handleCopyTestError = async () => {
    if (!lastTest?.message) return;
    const text = `Model: ${lastTest.model}\nWaktu: ${formatTestTime(lastTest.at)}\n${lastTest.message}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("Tersalin ✓");
    } catch {
      setCopyState("Gagal menyalin");
    }
    setTimeout(() => setCopyState(""), 2500);
  };

  const handleSaveDefaultBudget = (e) => {
    e.preventDefault();
    const val = parseAmountInput(budgetDraft);
    onSaveDefaultBudget(val);
    onNotify({
      message: val > 0 ? "Default budget bulanan disimpan." : "Default budget dihapus.",
      tone: val > 0 ? "success" : "info",
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const rawObj = JSON.parse(text);
      const parsedBackup = parseBackupObject(rawObj);
      onRequestRestore(parsedBackup);
    } catch (err) {
      onNotify({
        message: `Pemulihan gagal: ${err?.message || "File JSON tidak valid."}`,
        tone: "danger",
        duration: 5000,
      });
    }
  };

  const handleCSVChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsedCSV = parseCSVTransactions(text);
      onRequestImportCSV(parsedCSV);
    } catch (err) {
      onNotify({
        message: `Impor CSV gagal: ${err?.message || "Format CSV tidak dikenali."}`,
        tone: "danger",
        duration: 5000,
      });
    }
  };

  return (
    <div className="fade">
      {/* Gemini Config */}
      <section className="card">
        <div className="card-title" style={{ marginBottom: 8 }}>
          <IconSpark size={16} /> AI Parser (Gemini)
        </div>

        <div
          style={{
            fontSize: 12,
            marginBottom: 12,
            color: geminiKey ? "var(--income)" : "var(--text-secondary)",
            fontWeight: 600,
          }}
        >
          {geminiKey
            ? `Gemini AI Aktif (${maskApiKey(geminiKey)})`
            : "Mode Pintar (Offline) aktif — gratis tanpa API key"}
        </div>

        <label htmlFor="set-model" className="field-label">
          Model AI
        </label>
        <select
          id="set-model"
          value={geminiModel}
          onChange={(e) => {
            onSaveModel(e.target.value);
            onNotify({ message: `Model diubah ke ${e.target.value}`, tone: "info" });
          }}
          className="input"
          style={{ marginBottom: 12 }}
        >
          {modelList.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>

        <form onSubmit={handleSaveKey}>
          <label htmlFor="set-key" className="field-label">
            {geminiKey ? "Ganti Gemini API Key" : "Gemini API Key"}
          </label>
          <div className="input-wrap" style={{ marginBottom: 10 }}>
            <input
              id="set-key"
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={geminiKey ? "Masukkan API key baru" : "Tempel API key dari Google AI Studio"}
              autoComplete="off"
              spellCheck={false}
              className="input input-with-addon input-mono"
            />
            <button
              type="button"
              className="input-addon-btn"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Sembunyikan key" : "Lihat key"}
            >
              {showKey ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </button>
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: geminiKey ? 8 : 0 }}>
            <button
              type="submit"
              className="btn-primary"
              disabled={!keyInput.trim()}
              style={{ flex: 1 }}
            >
              Simpan Key
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ width: "auto", padding: "0 14px" }}
              onClick={handleTestKey}
              disabled={testingKey || (!keyInput.trim() && !geminiKey)}
            >
              {testingKey ? "Menguji..." : "Uji Koneksi"}
            </button>
          </div>
        </form>

        {geminiKey && (
          <button type="button" className="btn-danger-outline" onClick={onRemoveKey}>
            Hapus API Key
          </button>
        )}

        {lastTest && (
          <div className={`ai-test-result ${lastTest.ok ? "ok" : "fail"}`}>
            <div className="ai-test-head">
              <span>{lastTest.ok ? "✓ Koneksi terakhir berhasil" : "✕ Koneksi terakhir gagal"}</span>
              <span className="ai-test-time num">{formatTestTime(lastTest.at)}</span>
            </div>
            <div className="ai-test-model">Model: {lastTest.model || "-"}</div>
            {!lastTest.ok && (
              <>
                <code className="ai-test-error">{lastTest.message}</code>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={handleCopyTestError}
                  style={{ marginTop: 8, width: "auto", minHeight: 36, padding: "0 12px" }}
                >
                  {copyState || "Salin detail error"}
                </button>
              </>
            )}
          </div>
        )}

        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 10, lineHeight: 1.55 }}>
          API key dikirim langsung melalui header HTTPS ke Google AI Studio dan tidak disimpan di server mana pun.
        </p>
      </section>

      {/* Preferensi Target & Budget Default */}
      <section className="card">
        <div className="card-title" style={{ marginBottom: 4 }}>
          Target & Preferensi
        </div>
        <div className="card-subtitle" style={{ marginBottom: 12 }}>
          Target tabungan + investasi serta default budget konsumsi bulanan.
        </div>

        <label className="field-label">Target Health Score (%)</label>
        <div className="segment-row" style={{ marginBottom: 10 }}>
          {[10, 15, 20, 30].map((v) => (
            <button
              key={v}
              type="button"
              className={`segment-btn num ${healthTarget === v ? "active" : ""}`}
              onClick={() => onSaveHealthTarget(v)}
            >
              {v}%
            </button>
          ))}
        </div>

        <label htmlFor="set-target" className="field-label">
          Target kustom ({MIN_HEALTH_TARGET}–{MAX_HEALTH_TARGET}%)
        </label>
        <input
          id="set-target"
          type="number"
          min={MIN_HEALTH_TARGET}
          max={MAX_HEALTH_TARGET}
          value={healthTarget}
          onChange={(e) => onSaveHealthTarget(e.target.value)}
          className="input num"
        />

        <div className="card-divider">
          <label htmlFor="set-default-budget" className="field-label">
            Default Budget Konsumsi Bulanan (Rp)
          </label>
          <form onSubmit={handleSaveDefaultBudget} style={{ display: "flex", gap: 8 }}>
            <input
              id="set-default-budget"
              type="text"
              inputMode="numeric"
              value={budgetDraft}
              onChange={(e) => setBudgetDraft(formatThousandsInput(e.target.value))}
              placeholder="Opsional (mis. 3.000.000)"
              className="input num"
              style={{ flex: 1, padding: "9px 12px" }}
            />
            <button
              type="submit"
              className="btn-secondary btn-sm"
              style={{ width: "auto", minHeight: 40, padding: "0 14px" }}
            >
              Simpan
            </button>
          </form>
        </div>

        <div className="card-divider" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>
              Sensor nominal saat dibuka
            </div>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
              Otomatis samarkan saldo tiap kali aplikasi dibuka di tempat umum.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={privacyOnLaunch}
            onClick={onTogglePrivacyOnLaunch}
            className={`segment-btn ${privacyOnLaunch ? "active" : ""}`}
            style={{ flex: "none", minWidth: 74, minHeight: 34, fontSize: 11.5 }}
          >
            {privacyOnLaunch ? "Aktif" : "Nonaktif"}
          </button>
        </div>

        <div className="card-divider">
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)", marginBottom: 2 }}>
            Halaman Awal Aplikasi
          </div>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 8 }}>
            Pilih tab pertama yang terbuka saat masuk ke dompet.
          </div>
          <div className="segment-row">
            {[
              { id: "chat", label: "Catat AI" },
              { id: "dashboard", label: "Dashboard" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segment-btn ${startTab === opt.id ? "active" : ""}`}
                onClick={() => onSaveStartTab?.(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Ekspor & Laporan */}
      <section className="card">
        <div className="card-title" style={{ marginBottom: 4 }}>
          Ekspor & Laporan
        </div>
        <div className="card-subtitle" style={{ marginBottom: 12 }}>
          Unduh spreadsheet CSV atau cetak laporan bulanan PDF.
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
          <button type="button" className="btn-secondary" onClick={onExportCSVMonth}>
            <IconDownload size={15} /> CSV {MONTHS[selectedMonth]}
          </button>
          <button type="button" className="btn-secondary" onClick={onExportCSVAll}>
            <IconDownload size={15} /> CSV Semua
          </button>
        </div>

        <button type="button" className="btn-primary" onClick={onPrintReport}>
          <IconPrinter size={16} /> Cetak / Simpan PDF ({MONTHS[selectedMonth]})
        </button>
      </section>

      {/* Cadangan & Zona Bahaya */}
      <section className="card">
        <div className="card-title" style={{ marginBottom: 4 }}>
          Cadangan & Data
        </div>
        <div className="card-subtitle num" style={{ marginBottom: 12 }}>
          {transactionsCount} transaksi · {budgetsCount} budget bulanan tersimpan lokal
          <br />
          <span style={{ color: lastBackupAt ? "var(--income)" : "var(--warning)" }}>
            {formatBackupStatus(lastBackupAt)}
          </span>
        </div>

        <button
          type="button"
          className="btn-secondary"
          style={{ marginBottom: 8 }}
          onClick={onBackupJSON}
        >
          <IconCloud size={16} /> Backup JSON (Drive / Unduh)
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: "none" }}
          onChange={handleFileChange}
        />
        <button
          type="button"
          className="btn-secondary"
          style={{ marginBottom: 8 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <IconUpload size={16} /> Pulihkan Backup JSON
        </button>

        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,text/csv"
          style={{ display: "none" }}
          onChange={handleCSVChange}
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={() => csvInputRef.current?.click()}
        >
          <IconUpload size={16} /> Impor dari CSV
        </button>

        <div className="card-divider">
          <button type="button" className="btn-danger-outline" onClick={onRequestResetAll}>
            <IconTrash size={15} /> Hapus Semua Data
          </button>
        </div>
      </section>

      <section className="card" style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.8 }}>
        <div style={{ fontWeight: 700, color: "var(--text-primary)", marginBottom: 2 }}>
          dompet. v{APP_VERSION}
        </div>
        Framework: Y = C + I + S
        <br />
        Penyimpanan: Lokal di browser (localStorage)
        <br />
        AI Parser: {geminiKey ? `Gemini (${geminiModel})` : "Mode Pintar (Offline)"}
      </section>
    </div>
  );
}
