import { useState } from "react";
import { IconEye, IconEyeOff, IconSpark } from "../components/Icons.jsx";
import { Wordmark } from "../components/Wordmark.jsx";
import { GEMINI_MODELS } from "../constants/categories.js";

export function OnboardingScreen({
  geminiModel,
  onSaveModel,
  onSaveKey,
  onSkip,
}) {
  const [keyInput, setKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    onSaveKey(keyInput);
  };

  return (
    <main className="onboarding-shell fade">
      <div style={{ marginTop: 28 }}>
        <div style={{ marginBottom: 10 }}>
          <Wordmark size={34} gradientId="wmOnboarding" />
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 8 }}>
          <IconSpark size={20} /> Tingkatkan dengan Gemini AI
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.65, marginBottom: 20 }}>
          Gunakan <strong style={{ color: "var(--income)" }}>Gemini API</strong> dari Google agar pencatatan kalimat bebas & tanya-jawab AI makin akurat. Tersedia{" "}
          <strong style={{ color: "var(--income)" }}>tier gratis</strong> sesuai kuota akun Google AI Studio.
        </p>

        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#a78bfa", marginBottom: 10 }}>
            Cara mendapatkan API Key gratis:
          </div>
          {[
            "Buka aistudio.google.com",
            "Masuk dengan akun Google",
            "Klik 'Get API Key' lalu buat key baru",
            "Salin dan tempel key di bawah",
          ].map((step, i) => (
            <div key={step} style={{ display: "flex", gap: 10, marginBottom: i === 3 ? 0 : 8, alignItems: "center" }}>
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: "var(--brand-gradient)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 11,
                  fontWeight: 700,
                  flexShrink: 0,
                  color: "#ffffff",
                }}
              >
                {i + 1}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{step}</div>
            </div>
          ))}
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="onb-model" className="field-label">
            Model AI
          </label>
          <select
            id="onb-model"
            value={geminiModel}
            onChange={(e) => onSaveModel(e.target.value)}
            className="input"
            style={{ marginBottom: 12 }}
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <label htmlFor="onb-key" className="field-label">
            Gemini API Key
          </label>
          <div className="input-wrap" style={{ marginBottom: 14 }}>
            <input
              id="onb-key"
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className="input input-with-addon"
              style={{ fontFamily: "monospace", fontSize: 12.5 }}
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

          <button
            type="submit"
            className="btn-primary"
            disabled={!keyInput.trim()}
            style={{ marginBottom: 10 }}
          >
            Simpan & Mulai
          </button>
        </form>

        <button type="button" onClick={onSkip} className="btn-ghost">
          Kembali ke Mode Pintar (Gratis)
        </button>

        <p style={{ fontSize: 11, color: "var(--text-muted)", textAlign: "center", marginTop: 14 }}>
          API key dan seluruh data keuangan hanya disimpan secara lokal di browser ini.
        </p>
      </div>
    </main>
  );
}
