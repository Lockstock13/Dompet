export function formatRp(n, masked = false) {
  if (masked) return "Rp ••••••";
  const value = Math.round(Math.abs(Number(n) || 0));
  return "Rp " + value.toLocaleString("id-ID");
}

export function formatSignedRp(n, masked = false) {
  if (masked) return "Rp ••••••";
  const num = Number(n) || 0;
  const prefix = num < 0 ? "-" : "";
  return `${prefix}${formatRp(num)}`;
}

export function formatShort(n, masked = false) {
  if (masked) return "Rp ••••";
  const num = Number(n) || 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "");
    return `${sign}Rp ${val}M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, "");
    return `${sign}Rp ${val}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

/**
 * Extract digits from a user-typed Rupiah input string.
 */
export function sanitizeDigits(raw) {
  return String(raw ?? "").replace(/\D+/g, "");
}

/**
 * Format a numeric string or number with Indonesian thousand separators (e.g. "1.500.000").
 */
export function formatThousandsInput(raw) {
  const digits = sanitizeDigits(raw);
  if (!digits) return "";
  return Number(digits).toLocaleString("id-ID");
}

/**
 * Parse a Rupiah numeric input (with or without thousand dots) into a positive integer or 0.
 */
export function parseAmountInput(raw) {
  const digits = sanitizeDigits(raw);
  if (!digits) return 0;
  const num = parseInt(digits, 10);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

/**
 * Mask an API key for safe display in settings (e.g. "AIza••••••••1234").
 */
export function maskApiKey(key) {
  const k = String(key || "").trim();
  if (!k) return "";
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 4)}••••••••${k.slice(-4)}`;
}
