import { getCat } from "../constants/categories.js";
import { shiftDaysStr, todayStr } from "../utils/date.js";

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
      "ngajar", "les privat", "ojol", "jualan", "endorse", "commission", "komisi",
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
    keys: ["transfer masuk", "terima transfer", "dikirim", "kiriman", "dapet duit"],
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
    keys: ["cicilan", "kredit", "angsuran", "nyicil", "kpr", "dp", "pinjaman"],
    cat: "cicilan",
    type: "expense",
  },
  {
    keys: [
      "makan", "minum", "kopi", "coffee", "lunch", "sarapan", "dinner", "brunch",
      "resto", "warung", "cafe", "bakso", "nasi", "ayam", "pizza", "burger",
      "soto", "bebek", "seafood", "sushi", "boba", "milk tea", "jus", "mie",
      "indomie", "warteg", "kantin", "snack", "jajanan", "cimol", "cilok", "seblak",
    ],
    cat: "food",
    type: "expense",
  },
  {
    keys: [
      "grab", "gojek", "ojek", "bensin", "bbm", "pertalite", "pertamax", "parkir",
      "pakir", "tol", "bus", "krl", "mrt", "lrt", "taxi", "uber", "transjakarta",
      "kereta", "pesawat", "tiket",
    ],
    cat: "transport",
    type: "expense",
  },
  {
    keys: [
      "listrik", "pln", "air", "pdam", "wifi", "internet", "indihome", "gas",
      "ipl", "kontrakan", "kos", "sewa", "token", "pulsa", "paket data",
    ],
    cat: "utilities",
    type: "expense",
  },
  {
    keys: [
      "belanja", "indomaret", "alfamart", "shopee", "tokopedia", "supermarket",
      "groceries", "sayur", "buah", "sabun", "detergen",
    ],
    cat: "shopping",
    type: "expense",
  },
  {
    keys: [
      "netflix", "spotify", "games", "game", "bioskop", "cinema", "nonton",
      "hiburan", "youtube", "disney", "prime", "hbo", "karaoke",
    ],
    cat: "entertainment",
    type: "expense",
  },
  {
    keys: ["dokter", "obat", "apotek", "rumah sakit", "klinik", "bpjs", "vitamin", "suplemen"],
    cat: "health",
    type: "expense",
  },
  {
    keys: ["baju", "sepatu", "fashion", "celana", "tas", "tshirt", "kemeja", "dress", "jaket"],
    cat: "fashion",
    type: "expense",
  },
  {
    keys: ["kursus", "buku", "sekolah", "kuliah", "pendidikan", "udemy", "les", "workshop"],
    cat: "education",
    type: "expense",
  },
  {
    keys: ["salon", "spa", "perawatan", "skincare", "barbershop", "potong rambut", "gym", "fitness", "pilates", "yoga"],
    cat: "selfcare",
    type: "expense",
  },
  {
    keys: ["hadiah", "kado", "donasi", "sedekah", "zakat", "infaq", "sumbangan"],
    cat: "gifts",
    type: "expense",
  },
];

/**
 * Parse an Indonesian currency amount from free-form text.
 * Supports: "45rb", "1.5jt", "1,5 juta", "500k", "Rp 45.000", "1.250.000", "50000".
 */
export function extractAmount(text) {
  const t = String(text || "").toLowerCase();

  const jt = t.match(/(\d+(?:[.,]\d+)?)\s*(?:jt|juta)\b/);
  if (jt) {
    const val = Math.round(parseFloat(jt[1].replace(",", ".")) * 1_000_000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const rb = t.match(/(\d+(?:[.,]\d+)?)\s*(?:rb|ribu|k)\b/);
  if (rb) {
    const val = Math.round(parseFloat(rb[1].replace(",", ".")) * 1_000);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

  const grouped = t.match(/\b(\d{1,3}(?:\.\d{3})+)\b/);
  if (grouped) {
    const val = parseInt(grouped[1].replace(/\./g, ""), 10);
    return Number.isFinite(val) && val > 0 ? val : null;
  }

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

/**
 * Extract date from relative Indonesian cues ("kemarin").
 */
export function extractRelativeDate(text, now = new Date()) {
  const t = String(text || "").toLowerCase();
  if (/\bkemarin\b/.test(t)) {
    return shiftDaysStr(-1, now);
  }
  return todayStr(now);
}

/**
 * Strip currency tokens and relative date words so transaction notes read cleanly.
 */
export function cleanParsedNote(text, categoryId) {
  let cleaned = String(text || "").trim();
  cleaned = cleaned
    .replace(/\b(?:kemarin|hari ini)\b/gi, " ")
    .replace(/\brp\.?\s*/gi, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:jt|juta|rb|ribu|k)\b/gi, " ")
    .replace(/\b\d{1,3}(?:\.\d{3})+\b/g, " ")
    .replace(/\b\d{4,}\b/g, " ")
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
