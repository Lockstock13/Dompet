export const STORAGE_KEYS = {
  GEMINI_KEY: "dompet_gemini_key",
  GEMINI_MODEL: "dompet_gemini_model",
  HEALTH_TARGET: "dompet_health_target",
  TRANSACTIONS: "dompet_transactions",
  BUDGET_PREFIX: "dompet_budget_c_",
  PRIVACY_MODE: "dompet_privacy_mode",
  PRIVACY_ON_LAUNCH: "dompet_privacy_on_launch",
  LAST_BACKUP_AT: "dompet_last_backup_at",
  DASH_SECTIONS: "dompet_dash_sections_v2",
  DEFAULT_BUDGET: "dompet_default_budget_c",
  START_TAB: "dompet_start_tab",
  GEMINI_LAST_TEST: "dompet_gemini_last_test",
};

export const APP_VERSION = "2.2.0";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export const GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite (Rekomendasi · cepat & gratis)" },
  { id: "gemini-3.8-flash", label: "gemini-3.8-flash (Lebih pintar)" },
];

// Model lama yang sudah shutdown/dialihkan otomatis oleh Google.
// Dibuang dari pilihan supaya user tidak menabrak 404.
export const RETIRED_GEMINI_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-pro",
  "gemini-4-hydrogen",
]);


export const DEFAULT_HEALTH_TARGET = 20;
export const MIN_HEALTH_TARGET = 5;
export const MAX_HEALTH_TARGET = 90;

export const CATEGORIES = {
  expense: [
    { id: "food", label: "Makan & Minum", emoji: "🍜" },
    { id: "transport", label: "Transportasi", emoji: "🚗" },
    { id: "utilities", label: "Rumah & Utilitas", emoji: "🏠" },
    { id: "shopping", label: "Belanja & Kebutuhan", emoji: "🛒" },
    { id: "entertainment", label: "Hiburan & Lifestyle", emoji: "🎮" },
    { id: "health", label: "Kesehatan", emoji: "💊" },
    { id: "fashion", label: "Fashion", emoji: "👗" },
    { id: "education", label: "Pendidikan", emoji: "📚" },
    { id: "selfcare", label: "Perawatan Diri", emoji: "💆" },
    { id: "gifts", label: "Hadiah & Donasi", emoji: "🎁" },
    { id: "cicilan", label: "Cicilan", emoji: "💳" },
    { id: "other_expense", label: "Lain-lain", emoji: "🔧" },
  ],
  income: [
    { id: "salary", label: "Gaji", emoji: "💼" },
    { id: "freelance", label: "Freelance / Side Income", emoji: "💻" },
    { id: "investment_return", label: "Hasil Investasi", emoji: "📈" },
    { id: "bonus", label: "Bonus / THR", emoji: "🎉" },
    { id: "transfer_in", label: "Transfer Masuk", emoji: "🔄" },
    { id: "other_income", label: "Lain-lain", emoji: "🌟" },
  ],
  saving: [
    { id: "emergency", label: "Tabungan Darurat", emoji: "🛡️" },
    { id: "goal", label: "Tabungan Tujuan", emoji: "🎯" },
    { id: "investment", label: "Investasi Rutin", emoji: "💹" },
  ],
};

export const ALL_CATS = [
  ...CATEGORIES.expense,
  ...CATEGORIES.income,
  ...CATEGORIES.saving,
];

const CAT_BY_ID = new Map(ALL_CATS.map((cat) => [cat.id, cat]));

const CAT_TYPE_MAP = new Map([
  ...CATEGORIES.expense.map((cat) => [cat.id, "expense"]),
  ...CATEGORIES.income.map((cat) => [cat.id, "income"]),
  ...CATEGORIES.saving.map((cat) => [cat.id, "saving"]),
]);

export const DEFAULT_CATEGORY_BY_TYPE = {
  expense: "food",
  income: "salary",
  saving: "emergency",
};

export const FALLBACK_CATEGORY_BY_TYPE = {
  expense: "other_expense",
  income: "other_income",
  saving: "goal",
};

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

export const VALID_TX_TYPES = new Set(["income", "expense", "saving"]);

/**
 * Look up category metadata by ID with a safe fallback.
 */
export function getCat(id) {
  return CAT_BY_ID.get(id) || { id: "unknown", emoji: "💸", label: "Lainnya" };
}

/**
 * Infer the transaction type associated with a known category ID.
 */
export function getTypeForCategory(categoryId) {
  return CAT_TYPE_MAP.get(categoryId) || null;
}

/**
 * Return a category ID guaranteed to belong to the given transaction type.
 */
export function normalizeCategoryForType(type, categoryId) {
  const safeType = VALID_TX_TYPES.has(type) ? type : "expense";
  const allowed = CATEGORIES[safeType];
  if (allowed.some((c) => c.id === categoryId)) {
    return categoryId;
  }
  return FALLBACK_CATEGORY_BY_TYPE[safeType];
}
