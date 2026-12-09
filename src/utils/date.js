import { MONTHS } from "../constants/categories.js";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_RE = /^(\d{4})-(\d{2})$/;

export function pad2(n) {
  return String(n).padStart(2, "0");
}

/**
 * Format a local Date instance as YYYY-MM-DD.
 */
export function formatLocalDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Return today's date in local YYYY-MM-DD format.
 */
export function todayStr(now = new Date()) {
  return formatLocalDate(now);
}

/**
 * Return a relative local date string shifted by deltaDays from now.
 */
export function shiftDaysStr(deltaDays, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + deltaDays);
  return formatLocalDate(d);
}

/**
 * Parse YYYY-MM-DD strictly without UTC timezone shifts.
 * Returns { year, monthIndex, day } or null if invalid.
 */
export function parseDateParts(dateStr) {
  if (typeof dateStr !== "string") return null;
  const match = DATE_RE.exec(dateStr.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }

  return { year, monthIndex: month - 1, day };
}

export function isValidDateStr(dateStr) {
  return parseDateParts(dateStr) !== null;
}

export function isValidMonthKey(key) {
  if (typeof key !== "string") return false;
  const match = MONTH_KEY_RE.exec(key.trim());
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

export function getMonthKey(year, monthIndex) {
  return `${year}-${pad2(monthIndex + 1)}`;
}

export function isSameMonth(dateStr, year, monthIndex) {
  const parts = parseDateParts(dateStr);
  return parts !== null && parts.year === year && parts.monthIndex === monthIndex;
}

export function isSameYear(dateStr, year) {
  const parts = parseDateParts(dateStr);
  return parts !== null && parts.year === year;
}

/**
 * Whole days elapsed since an ISO timestamp (null if unparseable).
 */
export function daysSince(isoDate, now = new Date()) {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.floor((now.getTime() - ts) / (1000 * 60 * 60 * 24)));
}

export const BACKUP_REMINDER_DAYS = 14;

/**
 * True when there is data but no recent JSON backup.
 */
export function isBackupDue(
  lastBackupAt,
  transactionCount,
  days = BACKUP_REMINDER_DAYS,
  now = new Date()
) {
  if (!transactionCount) return false;
  const since = daysSince(lastBackupAt, now);
  return since === null || since >= days;
}

/**
 * Return the last `count` months ending at (year, monthIndex) in chronological order.
 */
export function getLastNMonths(year, monthIndex, count = 3) {
  const list = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(year, monthIndex - offset, 1);
    list.push({
      year: d.getFullYear(),
      monthIndex: d.getMonth(),
      label: MONTHS[d.getMonth()],
      key: getMonthKey(d.getFullYear(), d.getMonth()),
    });
  }
  return list;
}

/**
 * Deterministic descending comparator by date, then id.
 */
export function compareTxDesc(a, b) {
  const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
  if (dateDiff !== 0) return dateDiff;

  const numA = Number(a.id);
  const numB = Number(b.id);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numB - numA;
  }

  return String(b.id ?? "").localeCompare(String(a.id ?? ""), undefined, { numeric: true });
}

/**
 * Deterministic ascending comparator by date, then id.
 */
export function compareTxAsc(a, b) {
  return -compareTxDesc(a, b);
}

/**
 * Human-friendly Indonesian date label ("Hari ini", "Kemarin", or "30 Mar 2026").
 */
export function formatDateHuman(dateStr, now = new Date()) {
  if (dateStr === todayStr(now)) return "Hari ini";
  if (dateStr === shiftDaysStr(-1, now)) return "Kemarin";
  const parts = parseDateParts(dateStr);
  if (!parts) return String(dateStr || "");
  return `${parts.day} ${MONTHS[parts.monthIndex]} ${parts.year}`;
}
