export const BASE_URL = "https://hadith.inoor.ir/service";
export const WEB_BASE_URL = "https://hadith.inoor.ir/fa";

export interface QaelInfo {
  id: number;
  title: string;
  aliases: string[];
}

export const QAEL_LIST: QaelInfo[] = [
  { id: 13, title: "حدیث قدسی", aliases: ["قدسی", "حدیث قدسی", "qudsi", "hadith qudsi"] },
  {
    id: 14,
    title: "پیامبر اکرم (صلی الله علیه و آله)",
    aliases: ["پیامبر", "پیامبر اکرم", "رسول الله", "رسول خدا", "نبی", "حضرت محمد", "محمد", "prophet", "muhammad", "pbuh"],
  },
  {
    id: 15,
    title: "حضرت زهرا (سلام الله علیها)",
    aliases: ["حضرت زهرا", "فاطمه", "فاطمه زهرا", "زهرا", "fatimah", "fatima", "zahra"],
  },
  {
    id: 1,
    title: "امیرالمؤمنین (علیه السلام)",
    aliases: ["امیرالمؤمنین", "امیرالمومنین", "امام علی", "علی", "علی بن ابی طالب", "ali", "imam ali", "amir al-muminin"],
  },
  {
    id: 2,
    title: "امام حسن مجتبی (علیه السلام)",
    aliases: ["امام حسن", "امام حسن مجتبی", "حسن مجتبی", "حسن", "hasan", "imam hasan"],
  },
  {
    id: 3,
    title: "امام حسین (علیه السلام)",
    aliases: ["امام حسین", "حسین", "سیدالشهدا", "husayn", "hussain", "hussein", "imam husayn", "imam hussain"],
  },
  {
    id: 4,
    title: "امام سجاد (علیه السلام)",
    aliases: ["امام سجاد", "زین العابدین", "سجاد", "علی بن الحسین", "sajjad", "imam sajjad", "zayn al-abidin"],
  },
  {
    id: 5,
    title: "امام باقر (علیه السلام)",
    aliases: ["امام باقر", "باقر", "محمد باقر", "baqir", "imam baqir"],
  },
  {
    id: 6,
    title: "امام صادق (علیه السلام)",
    aliases: ["امام صادق", "صادق", "جعفر صادق", "جعفر بن محمد", "sadiq", "imam sadiq", "jafar sadiq"],
  },
  {
    id: 7,
    title: "امام کاظم (علیه السلام)",
    aliases: ["امام کاظم", "موسی کاظم", "موسی بن جعفر", "کاظم", "ابوالحسن", "kazim", "kadhim", "imam kazim"],
  },
  {
    id: 8,
    title: "امام رضا (علیه السلام)",
    aliases: ["امام رضا", "رضا", "علی بن موسی الرضا", "rida", "reza", "imam reza", "imam rida"],
  },
  {
    id: 9,
    title: "امام جواد (علیه السلام)",
    aliases: ["امام جواد", "جواد", "محمد تقی", "jawad", "javad", "imam jawad"],
  },
  {
    id: 10,
    title: "امام هادی (علیه السلام)",
    aliases: ["امام هادی", "هادی", "علی النقی", "hadi", "imam hadi"],
  },
  {
    id: 11,
    title: "امام حسن عسکری (علیه السلام)",
    aliases: ["امام عسکری", "امام حسن عسکری", "حسن عسکری", "عسکری", "askari", "imam askari"],
  },
  {
    id: 12,
    title: "امام زمان (عجل الله تعالی فرجه)",
    aliases: ["امام زمان", "مهدی", "امام مهدی", "صاحب الزمان", "حجت", "قائم", "mahdi", "imam mahdi"],
  },
  { id: 16, title: "مضمر", aliases: ["مضمر", "mudmar"] },
  { id: 17, title: "غیر معصوم", aliases: ["غیر معصوم", "non-infallible"] },
];

export const QAEL_ROLES: Record<number, string> = {
  1: "راوی معصوم",
  2: "صادر کننده",
  3: "قائل",
  4: "درباره معصوم",
};

export const CENTURIES: Record<number, string> = {
  1: "قرن اول",
  2: "قرن دوم",
  3: "قرن سوم",
  4: "قرن چهارم",
  5: "قرن پنجم",
  6: "قرن ششم",
  7: "قرن هفتم",
  8: "قرن هشتم",
  9: "قرن نهم",
  10: "قرن دهم",
  11: "قرن یازدهم",
  12: "قرن دوازدهم",
  14: "قرن چهاردهم",
};

/**
 * Normalize Arabic/Persian characters, strip tashkeel/diacritics and tatweel,
 * lowercase Latin text, and collapse whitespace for reliable matching.
 */
export function normalizeArabicPersian(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[يئى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/\u200c/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Resolve a speaker (معصوم / قائل) by numeric ID or Persian/Arabic/English name/alias.
 */
export function resolveSpeakerId(input: string | number): { id: number; title: string } | null {
  if (typeof input === "number" && Number.isInteger(input)) {
    const found = QAEL_LIST.find((q) => q.id === input);
    return found ? { id: found.id, title: found.title } : null;
  }

  const raw = String(input).trim();
  if (!raw) return null;

  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    const found = QAEL_LIST.find((q) => q.id === num);
    return found ? { id: found.id, title: found.title } : null;
  }

  const norm = normalizeArabicPersian(raw);

  // Exact match on normalized title or alias
  for (const q of QAEL_LIST) {
    if (normalizeArabicPersian(q.title) === norm) {
      return { id: q.id, title: q.title };
    }
    for (const alias of q.aliases) {
      if (normalizeArabicPersian(alias) === norm) {
        return { id: q.id, title: q.title };
      }
    }
  }

  // Substring match fallback
  for (const q of QAEL_LIST) {
    if (normalizeArabicPersian(q.title).includes(norm)) {
      return { id: q.id, title: q.title };
    }
    for (const alias of q.aliases) {
      const normAlias = normalizeArabicPersian(alias);
      if (normAlias.includes(norm) || norm.includes(normAlias)) {
        return { id: q.id, title: q.title };
      }
    }
  }

  return null;
}
