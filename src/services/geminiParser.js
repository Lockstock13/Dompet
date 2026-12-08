import {
  DEFAULT_GEMINI_MODEL,
  VALID_TX_TYPES,
  getTypeForCategory,
  normalizeCategoryForType,
} from "../constants/categories.js";
import { isValidDateStr, shiftDaysStr, todayStr } from "../utils/date.js";

function buildPrompt(message, today, yesterday) {
  return `You are a personal finance parser for Indonesian users (Y = C + I + S framework).
Parse the user's message into 1 or more transactions.

User message: "${message}"
Today: ${today}
Yesterday (kemarin): ${yesterday}

Allowed types and categoryId values:
- expense: food, transport, utilities, shopping, entertainment, health, fashion, education, selfcare, gifts, cicilan, other_expense
- income: salary, freelance, investment_return, bonus, transfer_in, other_income
- saving: emergency, goal, investment

Rules:
- Indonesian slang/shorthand amounts: 45rb = 45000, 1.5jt = 1500000, 500k = 500000, 45.000 = 45000.
- If the message mentions multiple distinct items (e.g. "kopi 25rb dan parkir 5rb"), output multiple items in the array.
- If "kemarin" is mentioned, use "${yesterday}". Otherwise default to "${today}" unless an explicit date is stated.
- Keep "note" short and clean in Indonesian.

Return ONLY JSON matching:
{"transactions":[{"type":"income|expense|saving","categoryId":"<id>","amount":<positive integer>,"note":"<short description>","date":"YYYY-MM-DD"}]}`;
}

/**
 * Sanitize raw JSON returned by Gemini into a clean array of transaction drafts.
 */
export function sanitizeGeminiPayload(payload, fallbackNote, today = todayStr()) {
  let items = [];
  if (Array.isArray(payload)) {
    items = payload;
  } else if (payload && Array.isArray(payload.transactions)) {
    items = payload.transactions;
  } else if (payload && typeof payload === "object") {
    items = [payload];
  }

  return items
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const inferredType = getTypeForCategory(item.categoryId);
      const type = VALID_TX_TYPES.has(item.type)
        ? item.type
        : inferredType || "expense";

      const categoryId = normalizeCategoryForType(type, item.categoryId);
      const rawAmount =
        typeof item.amount === "number"
          ? item.amount
          : Number(String(item.amount ?? "").replace(/[^\d.-]/g, ""));
      const amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) : 0;

      const date = isValidDateStr(item.date) ? item.date.trim() : today;
      const note =
        typeof item.note === "string" && item.note.trim()
          ? item.note.trim()
          : fallbackNote;

      return {
        type,
        categoryId,
        amount,
        note,
        date,
      };
    })
    .filter((tx) => tx.amount > 0);
}

export function describeGeminiError(err, model) {
  const em = String(err?.message || "Unknown error");
  const lower = em.toLowerCase();

  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("network request failed")
  ) {
    return {
      message: em,
      hint: "Tidak bisa menghubungi Google. Cek koneksi internet lalu coba lagi (VPN/adblock kadang memblokir).",
    };
  }
  if (
    lower.includes("api key not valid") ||
    lower.includes("api_key_invalid") ||
    lower.includes("api key expired")
  ) {
    return {
      message: em,
      hint: "API key tidak valid atau kedaluwarsa. Buat key baru di Google AI Studio lalu simpan ulang di sini.",
    };
  }
  if (lower.includes("unrestricted")) {
    return {
      message: em,
      hint: "Key ini berstatus Unrestricted dan sekarang ditolak Google. Di AI Studio → API Keys, klik Add restrictions → Restrict to Gemini API only.",
    };
  }
  if (lower.includes("leaked") || lower.includes("reported as leaked") || lower.includes("blocked")) {
    return {
      message: em,
      hint: "Key diblokir/dianggap bocor oleh Google. Buat API key baru di Google AI Studio, lalu simpan ulang.",
    };
  }
  if (
    lower.includes("not found") ||
    lower.includes("not supported for generatecontent") ||
    em.includes("404")
  ) {
    return {
      message: em,
      hint: `Model "${model}" tidak tersedia. Pilih model lain di Pengaturan, misalnya gemini-3.5-flash-lite.`,
    };
  }
  if (
    lower.includes("permission") ||
    lower.includes("denied") ||
    em.includes("403") ||
    em.includes("401")
  ) {
    return {
      message: em,
      hint: "Akses ditolak (401/403). Pastikan Generative Language API aktif, key dibatasi ke Gemini API, dan tidak ada HTTP-referrer restriction.",
    };
  }
  if (lower.includes("quota") || lower.includes("rate") || em.includes("429")) {
    return {
      message: em,
      hint: "Kuota/batas free tier tercapai. Tunggu sebentar lalu coba lagi, atau ganti model.",
    };
  }
  if (lower.includes("max_tokens") || lower.includes("tanpa output") || lower.includes("diblokir")) {
    return {
      message: em,
      hint: "Respons AI terpotong atau diblokir. Coba lagi dengan kalimat lebih singkat.",
    };
  }
  return {
    message: em,
    hint: "Periksa koneksi internet dan API key. Sementara itu pencatatan dialihkan ke parser lokal.",
  };
}

async function callGeminiAPI({ apiKey, model, prompt, maxOutputTokens = 2048 }) {
  const activeModel = model || DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    activeModel
  )}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens,
      },
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`;
    const reason = data?.error?.details?.find((d) => d && d.reason)?.reason;
    const err = new Error(reason ? `${errMsg} (${reason})` : errMsg);
    err.status = res.status;
    err.reason = reason;
    throw err;
  }

  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  // Gemini 3+ mengembalikan "thought parts" (thought: true). Ambil teks jawaban saja.
  const raw = parts
    .filter((p) => p && !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");

  if (!raw) {
    const block = data?.promptFeedback?.blockReason;
    if (block) throw new Error(`Permintaan diblokir (${block}).`);
    if (candidate?.finishReason) {
      throw new Error(`Model berhenti tanpa output (${candidate.finishReason}).`);
    }
  }

  return raw;
}

export async function parseWithGemini({
  text,
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  now = new Date(),
}) {
  const today = todayStr(now);
  const yesterday = shiftDaysStr(-1, now);
  const prompt = buildPrompt(text, today, yesterday);

  const raw = await callGeminiAPI({ apiKey, model, prompt });
  let parsedJson = null;

  try {
    parsedJson = JSON.parse(raw);
  } catch {
    const jsonMatch = raw.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (!jsonMatch) {
      throw new Error("Respons AI belum sesuai format. Coba ulangi dengan kalimat lebih singkat.");
    }
    parsedJson = JSON.parse(jsonMatch[0]);
  }

  const transactions = sanitizeGeminiPayload(parsedJson, text.trim(), today);
  if (transactions.length === 0) {
    throw new Error("Nominal transaksi belum terbaca oleh AI.");
  }

  return transactions;
}

export async function testGeminiConnection({ apiKey, model = DEFAULT_GEMINI_MODEL }) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) {
    throw new Error("API key belum diisi.");
  }

  const raw = await callGeminiAPI({
    apiKey: cleanKey,
    model,
    prompt: 'Return JSON: {"ok":true}',
    maxOutputTokens: 256,
  });

  if (!raw) {
    throw new Error("Model tidak memberikan respons.");
  }
  return true;
}
