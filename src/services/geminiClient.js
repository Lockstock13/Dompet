import { DEFAULT_GEMINI_MODEL } from "../constants/categories.js";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_TIMEOUT_MS = 25000;
const DEFAULT_RETRY_DELAY_MS = 700;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

/**
 * JSON Schema for the transaction parser. Sent through
 * generationConfig.responseJsonSchema so Gemini always returns valid JSON.
 */
export const TRANSACTION_RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    transactions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["expense", "income", "saving"] },
          categoryId: { type: "string" },
          amount: { type: "integer" },
          note: { type: "string" },
          date: { type: "string" },
        },
        required: ["type", "categoryId", "amount", "note", "date"],
      },
    },
  },
  required: ["transactions"],
};

function makeAbortError(message = "Permintaan dibatalkan.") {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function buildHttpError(data, status, statusText) {
  const errMsg =
    data?.error?.message || `HTTP ${status}${statusText ? ` ${statusText}` : ""}`;
  const details = Array.isArray(data?.error?.details) ? data.error.details : [];
  const reason = details.find((d) => d && d.reason)?.reason || null;
  const err = new Error(reason && !errMsg.includes(reason) ? `${errMsg} (${reason})` : errMsg);
  err.status = status;
  err.reason = reason;
  return err;
}

/**
 * Take only the human-facing text from a generateContent response.
 * Gemini 3+ may emit "thought" parts before the final answer.
 */
export function extractGeminiText(data) {
  const candidate = data?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const raw = parts
    .filter((part) => part && !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("")
    .trim();

  if (raw) return raw;

  const blockReason = data?.promptFeedback?.blockReason;
  if (blockReason) {
    const err = new Error(`Permintaan diblokir Google (${blockReason}).`);
    err.code = "BLOCKED";
    err.blockReason = blockReason;
    throw err;
  }

  const finishReason = candidate?.finishReason;
  if (finishReason === "MAX_TOKENS") {
    const err = new Error("Jawaban AI terpotong (MAX_TOKENS). Coba kalimat lebih singkat.");
    err.code = "MAX_TOKENS";
    throw err;
  }
  if (finishReason) {
    const err = new Error(`Model berhenti tanpa output (${finishReason}).`);
    err.code = "EMPTY";
    err.finishReason = finishReason;
    throw err;
  }

  const err = new Error("Model tidak memberikan jawaban.");
  err.code = "EMPTY";
  throw err;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isSchemaRejection(err) {
  if (Number(err?.status) !== 400) return false;
  return /response_?json_?schema|unknown name.*schema|invalid.*schema|schema.*invalid/i.test(
    String(err?.message || "")
  );
}

async function fetchOnce({
  apiKey,
  model,
  prompt,
  maxOutputTokens,
  responseMimeType,
  responseJsonSchema,
  timeoutMs,
  signal,
}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = () => controller.abort();

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw makeAbortError();
    }
    signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const generationConfig = { maxOutputTokens };
    if (responseMimeType) generationConfig.responseMimeType = responseMimeType;
    if (responseJsonSchema) generationConfig.responseJsonSchema = responseJsonSchema;

    const res = await fetch(
      `${API_BASE}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig,
        }),
        signal: controller.signal,
      }
    );

    const data = await res.json().catch(() => null);
    if (!res.ok) throw buildHttpError(data, res.status, res.statusText);
    return extractGeminiText(data);
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(
        `Permintaan ke Gemini melebihi ${Math.max(1, Math.round(timeoutMs / 1000))} detik.`
      );
      timeoutErr.code = "TIMEOUT";
      timeoutErr.cause = err;
      throw timeoutErr;
    }
    if (signal?.aborted) throw makeAbortError();
    if (err?.name === "AbortError" || err?.status || err?.code) throw err;
    err.code = "NETWORK";
    throw err;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * POST a prompt to Gemini with a hard timeout, one retry for transient
 * failures (429/5xx/network), and automatic fallback to the default model
 * when the requested model no longer exists.
 */
export async function requestGemini({
  apiKey,
  model = DEFAULT_GEMINI_MODEL,
  prompt,
  maxOutputTokens = 2048,
  responseMimeType = null,
  responseJsonSchema = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  retries = 1,
  fallbackModel = DEFAULT_GEMINI_MODEL,
  signal = null,
}) {
  const cleanKey = String(apiKey || "").trim();
  if (!cleanKey) {
    const err = new Error("API key belum diisi.");
    err.code = "NO_KEY";
    throw err;
  }
  if (!prompt) {
    const err = new Error("Prompt kosong.");
    err.code = "EMPTY_PROMPT";
    throw err;
  }

  const primary = model || DEFAULT_GEMINI_MODEL;
  const chain = [primary];
  if (fallbackModel && fallbackModel !== primary) chain.push(fallbackModel);

  let lastErr = null;

  for (const activeModel of chain) {
    let schemaEnabled = Boolean(responseJsonSchema);
    let transientAttempts = 0;

    for (;;) {
      if (signal?.aborted) throw makeAbortError();
      try {
        return await fetchOnce({
          apiKey: cleanKey,
          model: activeModel,
          prompt,
          maxOutputTokens,
          responseMimeType,
          responseJsonSchema: schemaEnabled ? responseJsonSchema : null,
          timeoutMs,
          signal,
        });
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        lastErr = err;

        // Older models / API revisions may reject responseJsonSchema. Retry
        // the same request without it instead of failing the whole parse.
        if (schemaEnabled && isSchemaRejection(err)) {
          schemaEnabled = false;
          continue;
        }

        const status = Number(err?.status);
        const modelMissing =
          status === 404 ||
          /not found|not supported for generatecontent/i.test(String(err?.message || ""));
        if (modelMissing) break;

        const retryable =
          err?.code === "NETWORK" || RETRYABLE_STATUS.has(status);
        if (!retryable || transientAttempts >= retries) throw err;

        transientAttempts += 1;
        await wait(retryDelayMs * transientAttempts);
      }
    }
  }

  throw lastErr || new Error("Permintaan ke Gemini gagal.");
}
