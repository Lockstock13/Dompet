import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_HEALTH_TARGET,
  MAX_HEALTH_TARGET,
  MIN_HEALTH_TARGET,
  RETIRED_GEMINI_MODELS,
  STORAGE_KEYS,
  VALID_TX_TYPES,
  normalizeCategoryForType,
} from "../constants/categories.js";
import { isValidDateStr, isValidMonthKey, todayStr } from "../utils/date.js";
import { createId } from "../utils/id.js";

function getStorage() {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function safeGetItem(key) {
  const store = getStorage();
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export const STORAGE_ERROR_EVENT = "dompet-storage-error";

function notifyStorageError(key, error) {
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent(STORAGE_ERROR_EVENT, { detail: { key, error } })
      );
    }
  } catch {
    // Ignore environments without CustomEvent support
  }
}

export function safeSetItem(key, value) {
  const store = getStorage();
  if (!store) return false;
  try {
    store.setItem(key, value);
    return true;
  } catch (error) {
    notifyStorageError(key, error);
    return false;
  }
}

/**
 * Ask the browser to keep localStorage data during storage pressure.
 * No-op (returns false) where the API is unavailable.
 */
export async function requestPersistentStorage() {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    if (navigator.storage.persisted && (await navigator.storage.persisted())) return true;
    return Boolean(await navigator.storage.persist());
  } catch {
    return false;
  }
}

export function safeRemoveItem(key) {
  const store = getStorage();
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function clampHealthTarget(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_HEALTH_TARGET;
  return Math.min(Math.max(n, MIN_HEALTH_TARGET), MAX_HEALTH_TARGET);
}

/**
 * Load and sanitize transactions from localStorage without ever overwriting corrupted raw data.
 */
export function loadTransactionsFromStorage() {
  const raw = safeGetItem(STORAGE_KEYS.TRANSACTIONS);
  if (!raw) return { transactions: [], corrupted: false };

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { transactions: [], corrupted: true };
    }

    const seen = new Set();
    const cleaned = parsed
      .filter((t) => t && typeof t === "object")
      .map((t) => {
        const type = VALID_TX_TYPES.has(t.type) ? t.type : "expense";
        const amount = Math.round(Number(t.amount));
        let id = t.id;
        if ((typeof id !== "number" && typeof id !== "string") || id === "" || seen.has(id)) {
          id = createId();
        }
        seen.add(id);

        return {
          id,
          type,
          categoryId: normalizeCategoryForType(type, t.categoryId),
          amount,
          note: typeof t.note === "string" ? t.note : "",
          date: isValidDateStr(t.date) ? t.date : todayStr(),
          ...(t.isDemo ? { isDemo: true } : {}),
        };
      })
      .filter((t) => Number.isFinite(t.amount) && t.amount > 0);

    return { transactions: cleaned, corrupted: false };
  } catch {
    return { transactions: [], corrupted: true };
  }
}

export function saveTransactionsToStorage(transactions) {
  return safeSetItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
}

export function loadLastGeminiTest() {
  const raw = safeGetItem(STORAGE_KEYS.GEMINI_LAST_TEST);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      ok: Boolean(parsed.ok),
      at: typeof parsed.at === "string" ? parsed.at : null,
      model: typeof parsed.model === "string" ? parsed.model : "",
      message: typeof parsed.message === "string" ? parsed.message : "",
    };
  } catch {
    return null;
  }
}

export function saveLastGeminiTest(result) {
  const payload = {
    ok: Boolean(result?.ok),
    at: result?.at || new Date().toISOString(),
    model: typeof result?.model === "string" ? result.model : "",
    message: typeof result?.message === "string" ? result.message : "",
  };
  safeSetItem(STORAGE_KEYS.GEMINI_LAST_TEST, JSON.stringify(payload));
  return payload;
}

export function loadSettingsFromStorage() {
  const geminiKey = (safeGetItem(STORAGE_KEYS.GEMINI_KEY) || "").trim();
  const storedModel = (safeGetItem(STORAGE_KEYS.GEMINI_MODEL) || "").trim();
  const geminiModel = !storedModel || RETIRED_GEMINI_MODELS.has(storedModel)
    ? DEFAULT_GEMINI_MODEL
    : storedModel;
  const rawTarget = safeGetItem(STORAGE_KEYS.HEALTH_TARGET);
  const healthTarget = rawTarget ? clampHealthTarget(rawTarget) : DEFAULT_HEALTH_TARGET;
  const privacyOnLaunch = safeGetItem(STORAGE_KEYS.PRIVACY_ON_LAUNCH) === "true";
  const privacyMode = privacyOnLaunch || safeGetItem(STORAGE_KEYS.PRIVACY_MODE) === "true";
  const lastBackupAt = safeGetItem(STORAGE_KEYS.LAST_BACKUP_AT) || null;
  const rawDefaultBudget = parseInt(safeGetItem(STORAGE_KEYS.DEFAULT_BUDGET) || "0", 10);
  const defaultBudget =
    Number.isFinite(rawDefaultBudget) && rawDefaultBudget > 0 ? rawDefaultBudget : 0;
  const rawStartTab = safeGetItem(STORAGE_KEYS.START_TAB);
  const startTab = rawStartTab === "dashboard" ? "dashboard" : "chat";

  return {
    geminiKey,
    geminiModel,
    healthTarget,
    privacyMode,
    privacyOnLaunch,
    lastBackupAt,
    defaultBudget,
    startTab,
  };
}

export function loadDashSectionsFromStorage() {
  const raw = safeGetItem(STORAGE_KEYS.DASH_SECTIONS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveDashSectionsToStorage(sections) {
  safeSetItem(STORAGE_KEYS.DASH_SECTIONS, JSON.stringify(sections));
}

export function getBudgetStorageKey(monthKey) {
  return `${STORAGE_KEYS.BUDGET_PREFIX}${monthKey}`;
}

export function loadMonthlyBudget(monthKey) {
  const raw = safeGetItem(getBudgetStorageKey(monthKey));
  const n = parseInt(raw || "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function saveMonthlyBudget(monthKey, amount) {
  const n = Math.round(Number(amount));
  if (!Number.isFinite(n) || n <= 0) {
    safeRemoveItem(getBudgetStorageKey(monthKey));
    return 0;
  }
  safeSetItem(getBudgetStorageKey(monthKey), String(n));
  return n;
}

/**
 * Collect all stored monthly budgets as a { "YYYY-MM": amount } map for backups.
 */
export function loadAllBudgetsFromStorage() {
  const store = getStorage();
  if (!store) return {};

  const budgets = {};
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key || !key.startsWith(STORAGE_KEYS.BUDGET_PREFIX)) continue;
      const monthKey = key.slice(STORAGE_KEYS.BUDGET_PREFIX.length);
      if (!isValidMonthKey(monthKey)) continue;
      const val = parseInt(store.getItem(key) || "0", 10);
      if (Number.isFinite(val) && val > 0) {
        budgets[monthKey] = val;
      }
    }
  } catch {
    return budgets;
  }
  return budgets;
}

/**
 * Replace all monthly budgets from a restored backup map.
 */
export function replaceAllBudgetsInStorage(budgets) {
  const store = getStorage();
  if (!store) return;

  try {
    const keysToRemove = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && key.startsWith(STORAGE_KEYS.BUDGET_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      store.removeItem(key);
    }
    for (const [monthKey, val] of Object.entries(budgets || {})) {
      if (!isValidMonthKey(monthKey)) continue;
      const n = Math.round(Number(val));
      if (Number.isFinite(n) && n > 0) {
        store.setItem(getBudgetStorageKey(monthKey), String(n));
      }
    }
  } catch {
    // Ignore storage errors gracefully
  }
}
