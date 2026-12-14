import { WEB_BASE_URL } from "./constants.js";

export interface AyahReference {
  surah?: string;
  surahNumber?: string;
  ayah?: string;
  text: string;
}

export interface ParsedHadith {
  fullText: string;
  sanad: string | null;
  matn: string;
  narrators: string[];
  quranReferences: AyahReference[];
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  laquo: "«",
  raquo: "»",
  zwnj: "\u200c",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

export function decodeHtmlEntities(str: string): string {
  return str.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity] ?? match;
  });
}

function getAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i");
  const m = re.exec(attrs);
  return m ? decodeHtmlEntities(m[1]).trim() : undefined;
}

export function extractAyahReferences(xml: string): AyahReference[] {
  const refs: AyahReference[] = [];
  const ayahRegex = /<Ayah\b([^>]*)>([\s\S]*?)<\/Ayah>/gi;
  let match: RegExpExecArray | null;
  while ((match = ayahRegex.exec(xml)) !== null) {
    const attrs = match[1] ?? "";
    const inner = stripHtml(match[2] ?? "");
    refs.push({
      surah: getAttr(attrs, "Name"),
      surahNumber: getAttr(attrs, "Soreh"),
      ayah: getAttr(attrs, "Ayah"),
      text: inner,
    });
  }
  return refs;
}

export function stripHtml(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw;
  s = s.replace(/<Ayah\b([^>]*)>([\s\S]*?)<\/Ayah>/gi, (_m, attrs: string, inner: string) => {
    const surah = getAttr(attrs, "Name");
    const ayah = getAttr(attrs, "Ayah");
    const cleanInner = stripHtml(inner);
    if (surah && ayah) {
      return `«${cleanInner}» (${surah}: ${ayah})`;
    }
    return `«${cleanInner}»`;
  });
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n");
  s = s.replace(/<p\b[^>]*>/gi, "");
  s = s.replace(/<[^>]+>/g, "");
  s = decodeHtmlEntities(s);
  s = s.replace(/[ \t]+/g, " ");
  s = s.replace(/\n{3,}/g, "\n\n");
  return s
    .split("\n")
    .map((line) => line.trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1 && arr[idx - 1].length > 0))
    .join("\n")
    .trim();
}

export function parseHadithXml(raw: string | null | undefined): ParsedHadith {
  if (!raw) {
    return {
      fullText: "",
      sanad: null,
      matn: "",
      narrators: [],
      quranReferences: [],
    };
  }

  const quranReferences = extractAyahReferences(raw);

  // Extract <Narrator> tags
  const narrators: string[] = [];
  const narratorRegex = /<Narrator\b[^>]*>([\s\S]*?)<\/Narrator>/gi;
  let nm: RegExpExecArray | null;
  while ((nm = narratorRegex.exec(raw)) !== null) {
    const clean = stripHtml(nm[1]);
    if (clean) narrators.push(clean);
  }

  // Extract <Document>...</Document> for sanad
  const docMatch = /<Document\b[^>]*>([\s\S]*?)<\/Document>/i.exec(raw);
  const sanad = docMatch ? stripHtml(docMatch[1]) || null : null;

  // Matn is everything outside <Document>...</Document>
  const matnRaw = docMatch ? raw.replace(/<Document\b[^>]*>[\s\S]*?<\/Document>/gi, " ") : raw;
  const matn = stripHtml(matnRaw);
  const fullText = stripHtml(raw);

  return {
    fullText,
    sanad,
    matn,
    narrators,
    quranReferences,
  };
}

export function formatHadithUrl(
  hadithId: number | string,
  tab: "translate" | "explanation" | "rejal" = "translate"
): string {
  return `${WEB_BASE_URL}/hadith/${hadithId}/${tab}`;
}
