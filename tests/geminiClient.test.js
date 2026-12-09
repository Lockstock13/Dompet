import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  DEFAULT_GEMINI_MODEL,
  RETIRED_GEMINI_MODELS,
  STORAGE_KEYS,
} from "../src/constants/categories.js";
import {
  extractGeminiText,
  requestGemini,
  TRANSACTION_RESPONSE_JSON_SCHEMA,
} from "../src/services/geminiClient.js";
import {
  describeGeminiError,
  parseWithGemini,
  testGeminiConnection,
} from "../src/services/geminiParser.js";
import { loadSettingsFromStorage } from "../src/services/storage.js";
import { isBackupDue } from "../src/utils/date.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete globalThis.window;
});

function jsonResponse(body, status = 200, statusText = "") {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: async () => body,
  };
}

function assistantText(text) {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

test("extractGeminiText ignores thought parts and joins answer text", () => {
  const text = extractGeminiText({
    candidates: [
      {
        content: {
          parts: [
            { text: "thinking...", thought: true },
            { text: '{"transactions":' },
            { text: "[]}" },
          ],
        },
      },
    ],
  });
  assert.equal(text, '{"transactions":[]}');
});

test("extractGeminiText reports blocked and empty responses", () => {
  assert.throws(
    () => extractGeminiText({ promptFeedback: { blockReason: "SAFETY" } }),
    (err) => err.code === "BLOCKED" && /SAFETY/.test(err.message)
  );
  assert.throws(
    () => extractGeminiText({ candidates: [{ finishReason: "MAX_TOKENS" }] }),
    (err) => err.code === "MAX_TOKENS"
  );
});

test("parseWithGemini reads the answer part, not the thought part", async () => {
  let sentBody = null;
  globalThis.fetch = async (_url, options) => {
    sentBody = JSON.parse(options.body);
    return jsonResponse(
      assistantText(
        JSON.stringify({
          transactions: [
            {
              type: "expense",
              categoryId: "food",
              amount: 25000,
              note: "Kopi",
              date: "2026-01-02",
            },
          ],
        })
      )
    );
  };

  const txs = await parseWithGemini({
    text: "kopi 25rb",
    apiKey: "test-key",
    now: new Date(2026, 0, 2),
  });

  assert.equal(txs.length, 1);
  assert.equal(txs[0].amount, 25000);
  assert.equal(txs[0].categoryId, "food");
  assert.deepEqual(
    sentBody.generationConfig.responseJsonSchema,
    TRANSACTION_RESPONSE_JSON_SCHEMA
  );
  assert.equal(sentBody.generationConfig.responseMimeType, "application/json");
  assert.equal(sentBody.generationConfig.temperature, undefined);
});

test("requestGemini surfaces a rejected unrestricted key with a helpful hint", async () => {
  globalThis.fetch = async () =>
    jsonResponse(
      {
        error: {
          code: 403,
          message: "Requests from this API key are unrestricted and have been rejected.",
          details: [{ reason: "API_KEY_UNRESTRICTED" }],
        },
      },
      403,
      "Forbidden"
    );

  let caught = null;
  try {
    await testGeminiConnection({ apiKey: "bad-key", model: DEFAULT_GEMINI_MODEL });
  } catch (err) {
    caught = err;
  }

  assert.ok(caught, "expected the request to fail");
  assert.equal(caught.status, 403);
  assert.equal(caught.reason, "API_KEY_UNRESTRICTED");
  assert.match(caught.message, /unrestricted/i);

  const info = describeGeminiError(caught, DEFAULT_GEMINI_MODEL);
  assert.match(info.hint, /Restrict to Gemini API/i);
});

test("requestGemini falls back to the default model on 404", async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    if (urls.length === 1) {
      return jsonResponse(
        { error: { message: "models/gemini-3.8-flash is not found" } },
        404,
        "Not Found"
      );
    }
    return jsonResponse(assistantText("ok"));
  };

  const text = await requestGemini({
    apiKey: "key",
    model: "gemini-3.8-flash",
    prompt: "hello",
    retries: 0,
  });

  assert.equal(text, "ok");
  assert.equal(urls.length, 2);
  assert.match(urls[0], /gemini-3\.8-flash/);
  assert.match(urls[1], /gemini-3\.5-flash-lite/);
});

test("requestGemini retries once on 429 then succeeds", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return jsonResponse({ error: { message: "Quota exceeded" } }, 429, "Too Many Requests");
    }
    return jsonResponse(assistantText("hello"));
  };

  const text = await requestGemini({
    apiKey: "key",
    model: DEFAULT_GEMINI_MODEL,
    prompt: "hello",
    retryDelayMs: 1,
    retries: 1,
  });

  assert.equal(text, "hello");
  assert.equal(calls, 2);
});

test("requestGemini stops at the timeout instead of hanging forever", async () => {
  globalThis.fetch = (_url, options) =>
    new Promise((_resolve, reject) => {
      const abort = () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        reject(err);
      };
      if (options.signal.aborted) abort();
      else options.signal.addEventListener("abort", abort, { once: true });
    });

  await assert.rejects(
    () =>
      requestGemini({
        apiKey: "key",
        model: DEFAULT_GEMINI_MODEL,
        prompt: "hello",
        timeoutMs: 25,
        retries: 0,
      }),
    (err) => err.code === "TIMEOUT"
  );
});

test("requestGemini retries without responseJsonSchema when the API rejects it", async () => {
  const bodies = [];
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    bodies.push(body);
    if (bodies.length === 1) {
      return jsonResponse(
        {
          error: {
            message:
              'Invalid JSON payload received. Unknown name "responseJsonSchema": Cannot find field.',
          },
        },
        400,
        "Bad Request"
      );
    }
    return jsonResponse(assistantText('{"ok":true}'));
  };

  const text = await requestGemini({
    apiKey: "key",
    model: DEFAULT_GEMINI_MODEL,
    prompt: "hello",
    responseJsonSchema: TRANSACTION_RESPONSE_JSON_SCHEMA,
    retries: 0,
  });

  assert.equal(text, '{"ok":true}');
  assert.equal(bodies.length, 2);
  assert.ok(bodies[0].generationConfig.responseJsonSchema);
  assert.equal(bodies[1].generationConfig.responseJsonSchema, undefined);
});

test("stored retired Gemini models migrate to the default", () => {
  const store = new Map([[STORAGE_KEYS.GEMINI_MODEL, "gemini-2.5-flash"]]);
  globalThis.window = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      key: (index) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    },
  };

  const settings = loadSettingsFromStorage();
  assert.equal(settings.geminiModel, DEFAULT_GEMINI_MODEL);
  assert.ok(RETIRED_GEMINI_MODELS.has("gemini-2.5-flash"));
  assert.ok(!RETIRED_GEMINI_MODELS.has(DEFAULT_GEMINI_MODEL));
});

test("backup reminder fires only when there is data and no recent backup", () => {
  const now = new Date("2026-05-20T12:00:00Z");
  assert.equal(isBackupDue(null, 0, 14, now), false);
  assert.equal(isBackupDue(null, 3, 14, now), true);
  assert.equal(isBackupDue("2026-05-18T12:00:00Z", 3, 14, now), false);
  assert.equal(isBackupDue("2026-01-01T12:00:00Z", 3, 14, now), true);
});
