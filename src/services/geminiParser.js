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

  if (lower.includes("api key not valid") || lower.includes("api_key_invalid")) {
    return {
      message: em,
      hint: "API key tidak valid. Pastikan key dari Google AI Studio benar dan masih aktif.",
    };
  }
  if (lower.includes("permission") || lower.includes("denied") || em.includes("403") || em.includes("401")) {
    return {
      message: em,
      hint: "Akses ditolak (401/403). Periksa pembatasan HTTP referrer atau status project di Google AI Studio.",
    };
  }
  if (lower.includes("quota") || lower.includes("rate") || em.includes("429")) {
    return {
      message: em,
      hint: "Kuota atau batas permintaan free tier tercapai. Tunggu sebentar lalu coba lagi.",
    };
  }
  if (lower.includes("not found") || em.includes("404")) {
    return {
      message: em,
      hint: `Model "${model}" tidak tersedia. Pilih model lain di Pengaturan.`,
    };
  }
  return {
    message: em,
    hint: "Periksa koneksi internet dan API key. Pencatatan sementara dialihkan ke parser lokal.",
  };
}

async function callGeminiAPI({ apiKey, model, prompt, maxOutputTokens = 512 }) {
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
        temperature: 0.1,
        maxOutputTokens,
      },
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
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
    maxOutputTokens: 32,
  });

  if (!raw) {
    throw new Error("Model tidak memberikan respons.");
  }
  return true;
}
