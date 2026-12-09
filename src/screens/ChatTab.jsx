import { useEffect, useMemo, useRef, useState } from "react";
import { IconCheck, IconClose, IconEdit, IconMic, IconSend, IconTrash } from "../components/Icons.jsx";
import {
  CATEGORIES,
  DEFAULT_CATEGORY_BY_TYPE,
  getCat,
} from "../constants/categories.js";
import {
  answerFinanceQuestionLocally,
  answerFinanceQuestionWithGemini,
  isFinanceQuestion,
  suggestAlternateCategories,
} from "../services/chatAssistant.js";
import { describeGeminiError, parseWithGemini } from "../services/geminiParser.js";
import { cleanParsedNote, parseLocalTransactions } from "../services/localParser.js";
import { isValidDateStr } from "../utils/date.js";
import { checkTransactionAnomaly, getQuickTemplates } from "../utils/finance.js";
import { formatRp, formatThousandsInput, parseAmountInput } from "../utils/format.js";

const DEFAULT_PROMPTS = [
  "🍜 makan siang 45rb",
  "☕ kopi 25rb",
  "🚗 bensin 50rb",
  "💼 gaji 8jt",
  "🛡️ nabung darurat 1jt",
  "💡 bulan ini boros di mana?",
];

export const INITIAL_CHAT_MSG = {
  id: "welcome",
  role: "assistant",
  text:
    'Halo! Ketik atau ucapkan transaksi, atau tanya kondisi keuanganmu:\n\n• "makan siang 45rb"\n• "kemarin kopi 25rb dan parkir 5rb"\n• "bulan ini boros di mana?"\n• "aman nggak jajan 200rb?"',
};

function toShortPromptAmount(amount) {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}rb`;
  }
  return String(amount);
}

export function ChatTab({
  transactions = [],
  messages,
  onChangeMessages,
  geminiKey,
  geminiModel,
  isOnline = true,
  selectedYear,
  selectedMonth,
  cBudget = 0,
  healthTarget = 20,
  pendingQuickPrompt = "",
  onConsumeQuickPrompt,
  onOpenManualForm,
  onOpenSetup,
  onSaveTransactions,
  onNotify,
}) {
  const [input, setInput] = useState("");
  const [parsing, setParsing] = useState(false);
  const [listening, setListening] = useState(false);
  const [inlineEdit, setInlineEdit] = useState(null);
  const [confirmedAnomalyMsgId, setConfirmedAnomalyMsgId] = useState(null);
  const messagesRef = useRef(null);
  const recognitionRef = useRef(null);
  const sendMessageRef = useRef(null);
  const speechSupported = useMemo(
    () =>
      typeof window !== "undefined" &&
      Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );

  const nowDate = new Date();
  const effectiveYear = selectedYear ?? nowDate.getFullYear();
  const effectiveMonth = selectedMonth ?? nowDate.getMonth();

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  useEffect(() => {
    const el = messagesRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [messages, parsing, inlineEdit, confirmedAnomalyMsgId]);

  const frequentPrompts = useMemo(() => {
    const templates = getQuickTemplates(transactions, 3);
    const custom = templates.map((t) => {
      const cat = getCat(t.categoryId);
      const label = cleanParsedNote(t.note, t.categoryId).toLowerCase();
      return `${cat.emoji} ${label} ${toShortPromptAmount(t.amount)}`;
    });
    const combined = [...custom];
    for (const def of DEFAULT_PROMPTS) {
      if (combined.length >= 6) break;
      const textOnly = def.replace(/^[^\s]+\s+/, "").toLowerCase();
      if (!combined.some((item) => item.toLowerCase().includes(textOnly.split(" ")[0]))) {
        combined.push(def);
      }
    }
    return combined;
  }, [transactions]);

  const clearPendingFlags = (list, statusNote = null) =>
    list.map((m) =>
      m.status === "pending" ? { ...m, status: statusNote || "superseded" } : m
    );

  const sendMessage = async (overrideText) => {
    const raw = (overrideText ?? input).trim();
    if (!raw || parsing) return;
    if (!overrideText) setInput("");

    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);

    onChangeMessages((prev) => [
      ...clearPendingFlags(prev, "cancelled"),
      { id: `${Date.now()}-u`, role: "user", text: raw },
    ]);
    setParsing(true);

    // Handle conversational finance Q&A ("bulan ini boros di mana?", "aman nggak jajan 200rb?")
    if (isFinanceQuestion(raw)) {
      let qaAnswer = null;
      let qaSource = "local";

      if (geminiKey && isOnline) {
        try {
          qaAnswer = await answerFinanceQuestionWithGemini({
            text: raw,
            transactions,
            year: effectiveYear,
            monthIndex: effectiveMonth,
            cBudget,
            healthTarget,
            apiKey: geminiKey,
            model: geminiModel,
          });
          qaSource = "gemini";
        } catch {
          qaAnswer = null;
        }
      }

      if (!qaAnswer) {
        qaAnswer = answerFinanceQuestionLocally({
          text: raw,
          transactions,
          year: effectiveYear,
          monthIndex: effectiveMonth,
          cBudget,
          healthTarget,
        });
        qaSource = "local";
      }

      onChangeMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-qa`,
          role: "assistant",
          text: qaAnswer,
          isQa: true,
          source: qaSource,
        },
      ]);
      setParsing(false);
      return;
    }

    let drafts = null;
    let parserSource = "local";
    let geminiNotice = null;

    if (geminiKey && isOnline) {
      try {
        drafts = await parseWithGemini({
          text: raw,
          apiKey: geminiKey,
          model: geminiModel,
        });
        parserSource = "gemini";
      } catch (err) {
        const info = describeGeminiError(err, geminiModel);
        geminiNotice = `⚠️ Gemini error: ${info.message}\n${info.hint}`;
        drafts = null;
      }
    }

    if (!drafts || drafts.length === 0) {
      drafts = parseLocalTransactions(raw);
      parserSource = "local";
    }

    if (geminiNotice) {
      onChangeMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-dbg`, role: "assistant", text: geminiNotice, isDebug: true },
      ]);
    }

    if (!drafts || drafts.length === 0) {
      onChangeMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-empty`,
          role: "assistant",
          text: 'Nominal transaksi belum terbaca. Coba tulis seperti "makan 45rb", "kopi 25.000", atau tanya "bulan ini boros di mana?".',
        },
      ]);
      setParsing(false);
      return;
    }

    onChangeMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-p`,
        role: "assistant",
        text:
          drafts.length > 1
            ? `Terdeteksi ${drafts.length} transaksi berikut:`
            : "Berikut transaksi yang terdeteksi:",
        status: "pending",
        source: parserSource,
        drafts,
      },
    ]);
    setParsing(false);
  };

  sendMessageRef.current = sendMessage;

  useEffect(() => {
    if (!pendingQuickPrompt) return;
    const text = pendingQuickPrompt;
    onConsumeQuickPrompt?.();
    sendMessageRef.current?.(text);
  }, [pendingQuickPrompt, onConsumeQuickPrompt]);

  const handlePasteClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) throw new Error("Clipboard API tidak tersedia");
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        onNotify?.({ message: "Clipboard kosong. Salin teks transaksi dulu.", tone: "info" });
        return;
      }
      setInput(text);
    } catch {
      onNotify?.({
        message: "Browser tidak mengizinkan tempel otomatis. Tekan lama kolom input lalu pilih Tempel.",
        tone: "info",
      });
    }
  };

  const handleToggleVoice = () => {
    const SpeechRec =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRec) {
      onNotify?.({
        message: "Input suara belum didukung di browser ini. Ketik langsung di kolom bawah.",
        tone: "info",
      });
      return;
    }

    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setListening(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "id-ID";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onstart = () => setListening(true);
      rec.onresult = (event) => {
        let transcript = "";
        let isFinal = false;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
          if (event.results[i].isFinal) isFinal = true;
        }
        const cleaned = transcript.trim();
        if (cleaned) setInput(cleaned);
        if (isFinal && cleaned) {
          try {
            rec.stop();
          } catch {
            // Ignore stop errors
          }
          setListening(false);
          sendMessageRef.current?.(cleaned);
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        recognitionRef.current = null;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          onNotify?.({
            message: "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk catat suara.",
            tone: "warning",
          });
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          onNotify?.({
            message: "Suara belum terdengar jelas, coba ucapkan lagi.",
            tone: "info",
          });
        }
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      rec.start();
    } catch {
      setListening(false);
      onNotify?.({
        message: "Gagal mengaktifkan mikrofon di browser ini.",
        tone: "warning",
      });
    }
  };

  const handleQuickSwitchCategory = (msgId, draftIdx, nextCategoryId) => {
    const nextCat = getCat(nextCategoryId);
    setConfirmedAnomalyMsgId(null);
    onChangeMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.drafts) return m;
        const nextDrafts = m.drafts.map((d, idx) =>
          idx === draftIdx
            ? {
                ...d,
                categoryId: nextCategoryId,
                note: d.note || nextCat.label,
              }
            : d
        );
        return { ...m, drafts: nextDrafts };
      })
    );
  };

  const handleConfirm = (msgId, drafts) => {
    const anomalyMsg = drafts.map((d) => checkTransactionAnomaly(d)).find(Boolean);
    if (anomalyMsg && confirmedAnomalyMsgId !== msgId) {
      setConfirmedAnomalyMsgId(msgId);
      return;
    }

    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);
    onSaveTransactions(drafts);
    onChangeMessages((prev) => [
      ...prev.map((m) => (m.id === msgId ? { ...m, status: "confirmed" } : m)),
      {
        id: `${Date.now()}-ok`,
        role: "assistant",
        text:
          drafts.length > 1
            ? `${drafts.length} transaksi berhasil disimpan. Ada lagi yang ingin dicatat?`
            : "Transaksi berhasil disimpan. Ada lagi yang ingin dicatat?",
      },
    ]);
  };

  const handleCancel = (msgId) => {
    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);
    onChangeMessages((prev) => [
      ...prev.map((m) => (m.id === msgId ? { ...m, status: "cancelled" } : m)),
      {
        id: `${Date.now()}-cancel`,
        role: "assistant",
        text: "Pencatatan dibatalkan. Silakan ketik ulang atau pilih contoh di bawah.",
      },
    ]);
  };

  const handleRemoveDraftItem = (msgId, draftIdx) => {
    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);
    onChangeMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId || !m.drafts) return m;
        const remaining = m.drafts.filter((_, idx) => idx !== draftIdx);
        if (remaining.length === 0) {
          return { ...m, status: "cancelled" };
        }
        return {
          ...m,
          text:
            remaining.length > 1
              ? `Terdeteksi ${remaining.length} transaksi berikut:`
              : "Berikut transaksi yang terdeteksi:",
          drafts: remaining,
        };
      })
    );
  };

  const startInlineEdit = (msgId, idx, draft) => {
    setConfirmedAnomalyMsgId(null);
    setInlineEdit({
      msgId,
      idx,
      type: draft.type,
      categoryId: draft.categoryId,
      amount: formatThousandsInput(draft.amount),
      note: draft.note || "",
      date: draft.date,
    });
  };

  const applyInlineEdit = () => {
    if (!inlineEdit) return;
    const amount = parseAmountInput(inlineEdit.amount);
    if (amount <= 0 || !isValidDateStr(inlineEdit.date)) return;

    onChangeMessages((prev) =>
      prev.map((m) => {
        if (m.id !== inlineEdit.msgId || !m.drafts) return m;
        const nextDrafts = m.drafts.map((d, idx) =>
          idx === inlineEdit.idx
            ? {
                type: inlineEdit.type,
                categoryId: inlineEdit.categoryId,
                amount,
                note: inlineEdit.note.trim() || getCat(inlineEdit.categoryId).label,
                date: inlineEdit.date,
              }
            : d
        );
        return { ...m, drafts: nextDrafts };
      })
    );
    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);
  };

  const handleClearChat = () => {
    const previous = messages;
    setInlineEdit(null);
    setConfirmedAnomalyMsgId(null);
    onChangeMessages([INITIAL_CHAT_MSG]);
    onNotify?.({
      message: "Riwayat chat dibersihkan.",
      tone: "info",
      duration: 5000,
      actionLabel: "Undo",
      onAction: () => onChangeMessages(previous),
    });
  };

  return (
    <div className="fade chat-layout">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
          <strong style={{ color: geminiKey && isOnline ? "var(--income)" : "var(--text-secondary)" }}>
            {geminiKey
              ? isOnline
                ? "Gemini AI aktif"
                : "Gemini siap · sedang offline"
              : "Parser lokal aktif"}
          </strong>
        </span>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {!geminiKey && (
            <button
              type="button"
              onClick={onOpenSetup}
              style={{ fontSize: 11, fontWeight: 700, color: "#c4b5fd", textDecoration: "underline" }}
            >
              Tingkatkan ke Gemini AI
            </button>
          )}
          {onOpenManualForm && (
            <button
              type="button"
              className="chat-manual-btn"
              onClick={onOpenManualForm}
              title="Buka form input manual"
            >
              + Manual
            </button>
          )}
          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleClearChat}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: 11,
                color: "var(--text-muted)",
                padding: "4px 8px",
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
              }}
              aria-label="Bersihkan riwayat chat"
            >
              <IconTrash size={12} /> Bersihkan
            </button>
          )}
        </div>
      </div>

      <div className="chat-messages" ref={messagesRef}>
        {messages.map((msg) => {
          const msgAnomaly =
            msg.status === "pending" && msg.drafts
              ? msg.drafts.map((d) => checkTransactionAnomaly(d)).find(Boolean)
              : null;

          return (
            <div
              key={msg.id}
              className={`chat-bubble ${msg.role}`}
              style={
                msg.isDebug
                  ? {
                      borderColor: "rgba(251, 191, 36, 0.35)",
                      background: "rgba(251, 191, 36, 0.08)",
                      color: "#fde68a",
                      fontSize: 12,
                    }
                  : undefined
              }
            >
              <div style={{ whiteSpace: "pre-line" }}>{msg.text}</div>

              {msg.isQa && (
                <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 6 }}>
                  Sumber: {msg.source === "gemini" ? "Gemini AI" : "Parser lokal"}
                </div>
              )}

              {msg.drafts && (
                <div>
                  {msg.drafts.map((draft, idx) => {
                    const cat = getCat(draft.categoryId);
                    const isEditingThis =
                      inlineEdit &&
                      inlineEdit.msgId === msg.id &&
                      inlineEdit.idx === idx;

                    if (isEditingThis) {
                      return (
                        <div key={idx} className="chat-draft-card" style={{ gap: 8 }}>
                          <div className="segment-row">
                            {[
                              ["income", "Masuk"],
                              ["expense", "Keluar"],
                              ["saving", "Tabungan"],
                            ].map(([v, l]) => (
                              <button
                                key={v}
                                type="button"
                                className={`segment-btn ${inlineEdit.type === v ? "active" : ""}`}
                                style={{ minHeight: 30, fontSize: 11, padding: "4px 6px", whiteSpace: "nowrap", flex: "1 1 auto" }}
                                onClick={() =>
                                  setInlineEdit((prev) => ({
                                    ...prev,
                                    type: v,
                                    categoryId: DEFAULT_CATEGORY_BY_TYPE[v],
                                  }))
                                }
                              >
                                {l}
                              </button>
                            ))}
                          </div>

                          <select
                            value={inlineEdit.categoryId}
                            onChange={(e) =>
                              setInlineEdit((prev) => ({ ...prev, categoryId: e.target.value }))
                            }
                            className="input"
                            style={{ padding: "7px 10px", fontSize: 12 }}
                          >
                            {CATEGORIES[inlineEdit.type].map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.emoji} {c.label}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            inputMode="numeric"
                            value={inlineEdit.amount}
                            onChange={(e) =>
                              setInlineEdit((prev) => ({
                                ...prev,
                                amount: formatThousandsInput(e.target.value),
                              }))
                            }
                            placeholder="Nominal (Rp)"
                            className="input num"
                            style={{ padding: "7px 10px", fontSize: 13, fontWeight: 700 }}
                          />

                          <input
                            type="text"
                            value={inlineEdit.note}
                            onChange={(e) =>
                              setInlineEdit((prev) => ({ ...prev, note: e.target.value }))
                            }
                            placeholder="Catatan"
                            className="input"
                            style={{ padding: "7px 10px", fontSize: 12 }}
                          />

                          <input
                            type="date"
                            value={inlineEdit.date}
                            onChange={(e) =>
                              setInlineEdit((prev) => ({ ...prev, date: e.target.value }))
                            }
                            className="input num"
                            style={{ padding: "7px 10px", fontSize: 12 }}
                          />

                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              style={{ flex: 1, minHeight: 34 }}
                              onClick={() => setInlineEdit(null)}
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              className="btn-primary btn-sm"
                              style={{ flex: 1, minHeight: 34 }}
                              onClick={applyInlineEdit}
                            >
                              Terapkan
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const prefix =
                      draft.type === "income" ? "+" : draft.type === "saving" ? "→ " : "-";

                    return (
                      <div key={idx} className="chat-draft-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <span style={{ fontWeight: 700, fontSize: 13 }}>
                            {cat.emoji} {cat.label}
                          </span>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span
                              className="num"
                              style={{
                                fontWeight: 800,
                                fontSize: 13,
                                color:
                                  draft.type === "income"
                                    ? "var(--income)"
                                    : draft.type === "saving"
                                    ? "var(--saving)"
                                    : "var(--expense)",
                              }}
                            >
                              {prefix}
                              {formatRp(draft.amount)}
                            </span>
                            {msg.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startInlineEdit(msg.id, idx, draft)}
                                  aria-label={`Ubah ${draft.note || cat.label}`}
                                  style={{
                                    padding: 4,
                                    color: "var(--text-muted)",
                                    display: "inline-flex",
                                  }}
                                >
                                  <IconEdit size={13} />
                                </button>
                                {msg.drafts.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDraftItem(msg.id, idx)}
                                    aria-label={`Hapus ${draft.note || cat.label} dari daftar`}
                                    style={{
                                      padding: 4,
                                      color: "var(--text-muted)",
                                      display: "inline-flex",
                                    }}
                                  >
                                    <IconClose size={13} />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                          {draft.date} · {draft.note}
                        </div>
                        {msg.status === "pending" && (() => {
                          const altIds = suggestAlternateCategories(draft.categoryId)
                            .filter((id) => id !== draft.categoryId)
                            .slice(0, 2);
                          if (altIds.length === 0) return null;
                          return (
                            <div className="alt-cat-row">
                              <span className="alt-cat-label">Ganti kategori:</span>
                              {altIds.map((altId) => {
                                const altCat = getCat(altId);
                                return (
                                  <button
                                    key={altId}
                                    type="button"
                                    className="alt-cat-chip"
                                    onClick={() => handleQuickSwitchCategory(msg.id, idx, altId)}
                                  >
                                    {altCat.emoji} {altCat.label}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}

                  {confirmedAnomalyMsgId === msg.id && msgAnomaly && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: "8px 10px",
                        borderRadius: 10,
                        background: "rgba(251, 191, 36, 0.1)",
                        border: "1px solid rgba(251, 191, 36, 0.35)",
                        fontSize: 11.5,
                        color: "#fde68a",
                        lineHeight: 1.45,
                      }}
                    >
                      {msgAnomaly} Klik <strong>Ya, Simpan</strong> di bawah untuk konfirmasi.
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                    <span style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                      Sumber: {msg.source === "gemini" ? "Gemini AI" : "Parser lokal"}
                    </span>
                    {msg.status === "confirmed" && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--income)" }}>
                        Tersimpan
                      </span>
                    )}
                    {msg.status === "cancelled" && (
                      <span style={{ fontSize: 11, color: "var(--text-muted)" }}>Dibatalkan</span>
                    )}
                  </div>

                  {msg.status === "pending" && !inlineEdit && (
                    <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                      <button
                        type="button"
                        onClick={() => handleConfirm(msg.id, msg.drafts)}
                        style={{
                          flex: 1,
                          minHeight: 38,
                          padding: "0 12px",
                          borderRadius: 10,
                          background: "linear-gradient(135deg,#22d3ee,#4ade80)",
                          color: "#08080f",
                          fontWeight: 800,
                          fontSize: 12.5,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 5,
                        }}
                      >
                        <IconCheck size={15} />
                        {confirmedAnomalyMsgId === msg.id
                          ? "Ya, Simpan"
                          : msg.drafts.length > 1
                          ? `Simpan Semua (${msg.drafts.length})`
                          : "Simpan"}
                      </button>
                      {msg.drafts.length === 1 && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          style={{ width: "auto", minHeight: 38 }}
                          onClick={() => startInlineEdit(msg.id, 0, msg.drafts[0])}
                          aria-label="Ubah draft"
                        >
                          <IconEdit size={14} /> Ubah
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        style={{ width: "auto", minHeight: 38 }}
                        onClick={() => handleCancel(msg.id)}
                        aria-label="Batalkan"
                      >
                        <IconClose size={14} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {parsing && (
          <div
            className="chat-bubble assistant"
            style={{ display: "inline-flex", gap: 5, padding: "12px 14px", width: "fit-content" }}
            aria-label="Memproses pesan"
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "var(--brand)",
                  animation: "pulseDot 1.2s ease infinite",
                  animationDelay: `${i * 0.2}s`,
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div className="chat-composer">
        <div className="quick-chips-scroll" aria-label="Contoh cepat">
          <button
            type="button"
            className="quick-chip quick-chip-paste"
            onClick={handlePasteClipboard}
            title="Tempel teks dari clipboard"
          >
            📋 Tempel
          </button>
          {frequentPrompts.map((example) => (
            <button
              key={example}
              type="button"
              className="quick-chip"
              onClick={() => setInput(example.replace(/^[^\s]+\s+/, ""))}
              title={`Isi "${example.replace(/^[^\s]+\s+/, "")}"`}
            >
              {example}
            </button>
          ))}
        </div>

        <form
          className="chat-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              listening
                ? "Mendengarkan suara (Indonesia)..."
                : 'Ketik transaksi atau tanya AI ("kopi 25rb")'
            }
            className="chat-input"
            aria-label="Tulis transaksi atau tanya AI"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={parsing}
              className={`chat-mic-btn ${listening ? "listening" : ""}`}
              aria-label={listening ? "Hentikan input suara" : "Catat lewat suara"}
              title={listening ? "Ketuk untuk berhenti merekam" : "Catat transaksi lewat suara"}
            >
              <IconMic size={17} />
            </button>
          )}
          <button
            type="submit"
            disabled={parsing || !input.trim()}
            className="chat-send-btn"
            aria-label="Kirim pesan"
          >
            <IconSend size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
