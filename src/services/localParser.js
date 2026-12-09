import { getCat } from "../constants/categories.js";
import { formatLocalDate, shiftDaysStr, todayStr } from "../utils/date.js";

const CATEGORY_RULES = [
  {
    keys: ["gaji", "gajian", "salary", "upah", "honor"],
    cat: "salary",
    type: "income",
  },
  {
    keys: [
      "freelance", "side job", "sidejob", "side hustle", "project", "klien", "client",
      "fee", "foto", "fotografi", "photography", "videografi", "video", "desain",
      "design", "nulis", "artikel", "konten", "content", "ngoding", "coding",
      "ngajar", "les privat", "jualan", "endorse", "commission", "komisi",
      "bayaran",
    ],
    cat: "freelance",
    type: "income",
  },
  {
    keys: [
      "bonus", "thr", "insentif", "reward", "cashback", "menang", "lomba",
      "hadiah uang", "prize", "juara", "kompetisi", "contest",
    ],
    cat: "bonus",
    type: "income",
  },
  {
    keys: [
      "transfer masuk", "terima transfer", "dikirim", "kiriman", "dapet duit",
      "refund", "reimburse", "klaim",
    ],
    cat: "transfer_in",
    type: "income",
  },
  {
    keys: ["dividen", "return", "hasil investasi", "kupon"],
    cat: "investment_return",
    type: "income",
  },
  {
    keys: ["tabungan darurat", "dana darurat", "emergency fund"],
    cat: "emergency",
    type: "saving",
  },
  {
    keys: ["investasi", "reksadana", "saham", "reksa", "crypto", "emas", "logam mulia"],
    cat: "investment",
    type: "saving",
  },
  {
    keys: ["nabung", "tabungan", "saving", "menabung", "celengan"],
    cat: "goal",
    type: "saving",
  },
  {
    keys: ["cicilan", "kredit", "angsuran", "nyicil", "kpr", "dp", "pinjaman", "paylater", "leasing"],
    cat: "cicilan",
    type: "expense",
  },
  {
    keys: [
      "makan", "minum", "kopi", "coffee", "lunch", "sarapan", "dinner", "brunch",
      "resto", "warung", "cafe", "bakso", "nasi", "ayam", "pizza", "burger",
      "soto", "bebek", "seafood", "sushi", "boba", "milk tea", "jus", "mie",
      "indomie", "warteg", "kantin", "snack", "jajanan", "cimol", "cilok", "seblak",
      "gorengan", "sate", "bubur", "martabak", "siomay", "batagor", "dimsum",
      "roti", "kue", "cokelat", "coklat", "es teh", "matcha", "ketoprak", "pecel", "rendang",
    ],
    cat: "food",
    type: "expense",
  },
  {
    keys: [
      "grab", "gojek", "ojek", "bensin", "bbm", "pertalite", "pertamax", "parkir",
      "pakir", "tol", "bus", "krl", "mrt", "lrt", "taxi", "uber", "transjakarta",
      "kereta", "pesawat", "ojol", "angkot", "maxim", "indrive",
    ],
    cat: "transport",
    type: "expense",
  },
  {
    keys: [
      "listrik", "pln", "air", "pdam", "wifi", "internet", "indihome", "gas",
      "ipl", "kontrakan", "kos", "sewa", "token", "pulsa", "paket data",
      "iuran", "elpiji", "lpg", "sampah",
    ],
    cat: "utilities",
    type: "expense",
  },
  {
    keys: [
      "belanja", "indomaret", "alfamart", "shopee", "tokopedia", "supermarket",
      "groceries", "sayur", "buah", "sabun", "detergen",
      "minimarket", "pasar", "toko", "swalayan", "sampo",
    ],
    cat: "shopping",
    type: "expense",
  },
  {
    keys: [
      "netflix", "spotify", "games", "game", "bioskop", "cinema", "nonton",
      "hiburan", "youtube", "disney", "prime", "hbo", "karaoke",
      "konser", "tiket konser",
    ],
    cat: "entertainment",
    type: "expense",
  },
  {
    keys: [
      "dokter", "obat", "apotek", "rumah sakit", "klinik", "bpjs", "vitamin", "suplemen",
      "suntik", "terapi",
    ],
    cat: "health",
    type: "expense",
  },
  {
    keys: [
      "baju", "sepatu", "fashion", "celana", "tas", "tshirt", "kemeja", "dress", "jaket",
      "sneakers", "topi", "kacamata", "sandal", "sendal",
    ],
    cat: "fashion",
    type: "expense",
  },
  {
    keys: [
      "kursus", "buku", "sekolah", "kuliah", "pendidikan", "udemy", "les", "workshop",
      "bimbel", "seminar", "pelatihan", "tryout",
    ],
    cat: "education",
    type: "expense",
  },
  {
    keys: [
      "salon", "spa", "perawatan", "skincare", "barbershop", "potong rambut", "gym", "fitness", "pilates", "yoga",
      "pijat", "massage",
    ],
    cat: "selfcare",
    type: "expense",
  },
  {
    keys: ["hadiah", "kado", "donasi", "sedekah", "zakat", "infaq", "sumbangan", "traktir"],
    cat: "gifts",
    type: "expense",
  },
];

/** Jakarta slang amounts, common in chat/voice input. */
const SLANG_AMOUNTS = {
  gocap: 50_000,
  ceban: 10_000,
  goceng: 5_000,
  seceng: 1_000,
  gopek: 500,
};

const WORD_UNITS = {
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
};

const NUMBER_WORD_TOKENS = new Set([
  ...Object.keys(WORD_UNITS),
  "sepuluh", "sebelas", "belas", "puluh", "ratus", "ribu", "juta",
  "sejuta", "seribu", "seratus", "setengah", "seperempat",
]);

const MONTH_NAME_INDEX = {
  januari: 0, jan: 0,
  februari: 1, feb: 1,
  maret: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4,
  juni: 5, jun: 5,
  juli: 6, jul: 6,
  agustus: 7, agu: 7, ags: 7,
  september: 8, sep: 8,
  oktober: 9, okt: 9,
  november: 10, nov: 10,
  desember: 11, des: 11,
};

const MONTH_NAME_RE =
  "januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|ags|sep|okt|nov|des";

/**
 * Parse a token sequence of Indonesian number words, e.g.
 * ["lima","puluh","ribu"] -> 50000, ["dua","juta","lima","ratus","ribu"] -> 2500000.
 * Returns null unless the sequence is grammatical and carries a ribu/juta scale.
 */
function parseWordNumberSequence(tokens) {
  let total = 0;
  let current = 0;
  let scaleSeen = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];

    if (tok === "setengah" || tok === "seperempat") {
      const frac = tok === "setengah" ? 0.5 : 0.25;
      const next = tokens[i + 1];
      if (next === "juta") {
        total += frac * 1_000_000;
      } else if (next === "ribu") {
        total += frac * 1_000;
      } else {
        return null;
      }
      scaleSeen = true;
      i += 1;
      continue;
    }
    if (tok === "sejuta") {
      total += (current || 1) * 1_000_000;
      current = 0;
      scaleSeen = true;
      continue;
    }
    if (tok === "seribu") {
      total += (current || 1) * 1_000;
      current = 0;
      scaleSeen = true;
      continue;
    }
    if (tok === "seratus") {
      current += 100;
      continue;
    }
    if (Object.hasOwn(WORD_UNITS, tok)) {
      current += WORD_UNITS[tok];
      continue;
    }
    if (tok === "sepuluh") {
      current += 10;
      continue;
    }
    if (tok === "sebelas") {
      current += 11;
      continue;
    }
    if (tok === "belas") {
      if (current === 0) return null;
      current += 10;
      continue;
    }
    if (tok === "puluh") {
      if (current === 0) return null;
      current *= 10;
      continue;
    }
    if (tok === "ratus") {
      current = (current || 1) * 100;
      continue;
    }
    if (tok === "ribu") {
      if (current === 0) return null;
      total += current * 1_000;
      current = 0;
      scaleSeen = true;
      continue;
    }
    if (tok === "juta") {
      if (current === 0) return null;
      total += current * 1_000_000;
      current = 0;
      scaleSeen = true;
      continue;
    }
    return null;
  }

  if (!scaleSeen || current !== 0) return null;
  return total > 0 ? Math.round(total) : null;
}

function extractWordAmount(text) {
  const tokens = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (!NUMBER_WORD_TOKENS.has(tokens[i])) continue;
    const seq = [];
    let j = i;
    while (j < tokens.length && NUMBER_WORD_TOKENS.has(tokens[j])) {
      seq.push(tokens[j]);
      j += 1;
    }
    const value = parseWordNumberSequence(seq);
    if (value) return value;
    i = j - 1;
  }
  return null;
}

function extractSlangAmount(text) {
  const m = String(text || "").toLowerCase().match(/\b(gocap|ceban|goceng|seceng|gopek)\b/);
  return m ? SLANG_AMOUNTS[m[1]] : null;
}

/**
 * Parse an Indonesian currency amount from free-form text.
 * Supports: "45rb", "5 rebu", "1.5jt", "1,5 juta", "500k", "Rp 45.000",
 * "1.250.000", "50000", "lima puluh ribu", "dua juta", "sejuta",
 * "setengah juta", "gocap", "ceban".
 */
export function extractAmount(text) {
  const t = String(text || "").toLowerCase();

  const jt = t.match(/(\d+(?:[.,]\d+)?)\s*(?:jt|jutaan|juta)\b/);
  if (jt) {
    const val = Math.round(parseFloat(jt[1].replace(",", ".")) * 1_000_000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const rb = t.match(/(\d+(?:[.,]\d+)?)\s*(?:rb|ribuan|ribu|rebu|k)\b/);
  if (rb) {
    const val = Math.round(parseFloat(rb[1].replace(",", ".")) * 1_000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const grouped = t.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if (grouped) {
    const val = parseInt(grouped[1].replace(/\./g, ""), 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const slang = extractSlangAmount(t);
  if (slang) return slang;

  const words = extractWordAmount(t);
  if (words) return words;

  const rpPlain = t.match(/\brp\s*(\d{3,})\b/i);
  if (rpPlain) {
    const val = parseInt(rpPlain[1], 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const plain = t.match(/\b(\d{4,})\b/);
  if (plain) {
    const val = parseInt(plain[1], 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  return null;
}

function makeDateStr(year, monthIndex, day) {
  const dt = new Date(year, monthIndex, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== monthIndex || dt.getDate() !== day) {
    return null;
  }
  return formatLocalDate(dt);
}

/**
 * Extract a local date from Indonesian cues: "kemarin", "2 hari lalu",
 * "dua hari yang lalu", "semalam", "besok", "lusa", "minggu lalu",
 * "bulan lalu", "tgl 5", "5 mei", "5 mei 2026", "12/05/2026".
 * Falls back to today.
 */
export function extractRelativeDate(text, now = new Date()) {
  const t = String(text || "").toLowerCase();

  const numeric = t.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (numeric) {
    const day = parseInt(numeric[1], 10);
    const month = parseInt(numeric[2], 10);
    let year = parseInt(numeric[3], 10);
    if (numeric[3].length === 2) year += 2000;
    const found = makeDateStr(year, month - 1, day);
    if (found) return found;
  }

  const dayMonth = t.match(new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_NAME_RE})(?:\\s+(\\d{4}))?\\b`));
  if (dayMonth) {
    const day = parseInt(dayMonth[1], 10);
    const monthIndex = MONTH_NAME_INDEX[dayMonth[2]];
    const year = dayMonth[3] ? parseInt(dayMonth[3], 10) : now.getFullYear();
    const found = makeDateStr(year, monthIndex, day);
    if (found) return found;
  }

  const tgl = t.match(/\bt(?:gl|anggal)\.?\s*(\d{1,2})\b/);
  if (tgl) {
    const found = makeDateStr(now.getFullYear(), now.getMonth(), parseInt(tgl[1], 10));
    if (found) return found;
  }

  const daysAgo = t.match(
    /\b(\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s+hari\s+(?:yang\s+)?lalu\b/
  );
  if (daysAgo) {
    const n = /^\d+$/.test(daysAgo[1])
      ? parseInt(daysAgo[1], 10)
      : (WORD_UNITS[daysAgo[1]] ?? 0);
    if (n > 0) return shiftDaysStr(-n, now);
  }

  if (/\bminggu\s+lalu\b/.test(t)) return shiftDaysStr(-7, now);

  if (/\bbulan\s+lalu\b/.test(t)) {
    const target = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return formatLocalDate(
      new Date(target.getFullYear(), target.getMonth(), Math.min(now.getDate(), lastDay))
    );
  }

  if (/\blusa\b/.test(t)) return shiftDaysStr(2, now);
  if (/\bbesok\b/.test(t)) return shiftDaysStr(1, now);
  if (/\bkemarin\b/.test(t)) return shiftDaysStr(-1, now);
  if (/\bsemalam\b/.test(t)) return shiftDaysStr(-1, now);

  return todayStr(now);
}

/**
 * Strip currency/date tokens and number words so transaction notes read cleanly.
 */
export function cleanParsedNote(text, categoryId) {
  let cleaned = String(text || "").trim();
  cleaned = cleaned
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, " ")
    .replace(new RegExp(`\\b\\d{1,2}\\s+(?:${MONTH_NAME_RE})(?:\\s+\\d{4})?\\b`, "gi"), " ")
    .replace(/\bt(?:gl|anggal)\.?\s*\d{1,2}\b/gi, " ")
    .replace(/\b\d+\s+hari\s+(?:yang\s+)?lalu\b/gi, " ")
    .replace(
      /\b(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s+hari\s+(?:yang\s+)?lalu\b/gi,
      " "
    )
    .replace(/\b(?:se)?minggu\s+lalu\b/gi, " ")
    .replace(/\bulan\s+lalu\b/gi, " ")
    .replace(/\b(?:kemarin|hari ini|besok|lusa|semalam|tadi)\b/gi, " ")
    .replace(/\brp\.?\s*/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:jt|jutaan|juta|rb|ribuan|ribu|rebu|k)\b/gi, " ")
    .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, " ")
    .replace(/\b\d{4,}\b/g, " ")
    .replace(/\b(?:gocap|ceban|goceng|seceng|gopek)\b/gi, " ");

  cleaned = cleaned
    .split(/\s+/)
    .filter((word) => {
      const key = word.toLowerCase().replace(/[^a-z]/g, "");
      return key && !NUMBER_WORD_TOKENS.has(key);
    })
    .join(" ");

  cleaned = cleaned
    .replace(/\s+/g, " ")
    .replace(/^[\s\-:,.;]+|[\s\-:,.;]+$/g, "")
    .trim();

  if (!cleaned) {
    return getCat(categoryId).label;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Parse a single transaction phrase locally.
 */
export function localParse(text, now = new Date()) {
  const t = String(text || "").toLowerCase();
  const amount = extractAmount(t);
  const date = extractRelativeDate(t, now);

  // Driver income ("ojol dapat 150rb") vs ride expense ("naik ojol 20rb"):
  // the bare "ojol" keyword now belongs to transport, so check the
  // income phrasing first.
  const mentionsOjol = /\b(ojol|ojek|ngojek|gojek|grab)\b/.test(t);
  const driverCue = /\b(narik|narlag|dapat|dpt|pendapatan|shift|hasil)\b/.test(t);
  const rideCue = /\b(naik|numpang|pesan|order)\b/.test(t);
  if (mentionsOjol && driverCue && !rideCue) {
    return {
      type: "income",
      categoryId: "freelance",
      amount,
      date,
      note: cleanParsedNote(text, "freelance"),
    };
  }

  for (const rule of CATEGORY_RULES) {
    if (rule.keys.some((k) => t.includes(k))) {
      return {
        type: rule.type,
        categoryId: rule.cat,
        amount,
        date,
        note: cleanParsedNote(text, rule.cat),
      };
    }
  }

  return {
    type: "expense",
    categoryId: "other_expense",
    amount,
    date,
    note: cleanParsedNote(text, "other_expense"),
  };
}

/**
 * Parse one or multiple transactions separated by newlines, semicolons, or " dan "/comma
 * when each segment contains an explicit amount.
 */
export function parseLocalTransactions(text, now = new Date()) {
  const raw = String(text || "").trim();
  if (!raw) return [];

  const segments = raw
    .split(/\n|;|,\s+(?=\D)|(?:\s+\bdan\b\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length > 1) {
    const parsedSegments = segments.map((seg) => localParse(seg, now));
    if (parsedSegments.every((item) => item.amount && item.amount > 0)) {
      const sameClause = !/[\n;]/.test(raw);
      const startsYesterday = /\bkemarin\b/i.test(segments[0]);
      if (sameClause && startsYesterday) {
        const yesterday = shiftDaysStr(-1, now);
        return parsedSegments.map((item, idx) =>
          /\b(kemarin|hari ini)\b/i.test(segments[idx]) ? item : { ...item, date: yesterday }
        );
      }
      return parsedSegments;
    }
  }

  const single = localParse(raw, now);
  return single.amount && single.amount > 0 ? [single] : [];
}
