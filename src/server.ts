import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { InoorHadithClient } from "./client.js";
import {
  CENTURIES,
  QAEL_LIST,
  QAEL_ROLES,
  resolveSpeakerId,
} from "./constants.js";
import { formatHadithUrl, parseHadithXml, stripHtml } from "./parser.js";
import type { HadithItem, SearchHadithRequest } from "./types.js";

function okText(text: string) {
  return {
    content: [{ type: "text" as const, text }],
  };
}

function errText(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: `Error: ${message}` }],
  };
}

function formatTocBreadcrumbs(item: HadithItem): string | null {
  if (!item.tocInfo || item.tocInfo.length === 0) return null;
  return item.tocInfo.map((t) => stripHtml(t.title)).join(" > ");
}

function formatHadithSummary(item: HadithItem, index?: number): string {
  const rawContent =
    item.text ||
    item.shortText ||
    (Array.isArray(item.highLight) && item.highLight.length > 0
      ? item.highLight.join(" ... ")
      : "");
  const parsed = parseHadithXml(rawContent);
  const headerPrefix = index !== undefined ? `${index}. ` : "";
  const sourceParts = [item.bookTitle];
  if (item.vol) sourceParts.push(`ج ${item.vol}`);
  if (item.pageNum) sourceParts.push(`ص ${item.pageNum}`);

  const lines: string[] = [
    `${headerPrefix}**[${item.hadithId}] ${sourceParts.join("، ")}**`,
  ];

  if (item.authorTitle) lines.push(`- مؤلف: ${item.authorTitle}`);

  const toc = formatTocBreadcrumbs(item);
  if (toc) lines.push(`- باب: ${toc}`);

  const validQaels = (item.qaelList ?? []).filter((q) => q.title && q.title.trim().length > 0);
  if (validQaels.length > 0) {
    const qaels = validQaels
      .map((q) => (q.roleTitle ? `${q.title.trim()} (${q.roleTitle})` : q.title.trim()))
      .join("، ");
    lines.push(`- منسوب به: ${qaels}`);
  }

  if (parsed.sanad) {
    lines.push(`- سند: ${parsed.sanad}`);
  }
  lines.push(`- متن: ${parsed.matn || parsed.fullText}`);

  if (parsed.quranReferences.length > 0) {
    const ayahs = parsed.quranReferences
      .map((a) => `${a.surah ?? "قرآن"}:${a.ayah ?? ""} «${a.text}»`)
      .join(" | ");
    lines.push(`- آیات: ${ayahs}`);
  }

  // Inline translation/explanation snippets if present in search results
  if (item.translateList && item.translateList.length > 0) {
    const t = item.translateList[0];
    lines.push(`- ترجمه (${t.sourceShortTitle || t.sourceMainTitle}): ${stripHtml(t.text)}`);
  }
  if (item.explanationList && item.explanationList.length > 0) {
    const ex = item.explanationList[0];
    lines.push(`- شرح (${ex.sourceShortTitle || ex.sourceMainTitle}): ${stripHtml(ex.text).slice(0, 400)}`);
  }

  const metaFlags: string[] = [];
  if (item.translateCount) metaFlags.push(`${item.translateCount} ترجمه`);
  if (item.explanationCount) metaFlags.push(`${item.explanationCount} شرح`);
  if (item.hadithRelatedCount) metaFlags.push(`${item.hadithRelatedCount} مرتبط`);
  if (item.hadithInbookCount) metaFlags.push(`${item.hadithInbookCount} استناد در کتب`);
  if (metaFlags.length > 0) {
    lines.push(`- منابع موجود: ${metaFlags.join(" | ")}`);
  }

  lines.push(`- لینک: ${formatHadithUrl(item.hadithId)}`);
  return lines.join("\n");
}

export function createServer(client = new InoorHadithClient()): McpServer {
  const server = new McpServer({
    name: "inoor-hadith-mcp",
    version: "1.0.0",
  });

  // 1. search_hadith
  server.tool(
    "search_hadith",
    "Search Jame' al-Ahadith (جامع الاحادیث نور - 393,000+ Shia narrations across 199 books). Supports searching in Arabic hadith text, Persian translations, or explanations, with filters for book name/ID, speaker (معصوم/قائل), century, and morphological matching.",
    {
      query: z.string().min(1).describe("Search query in Arabic or Persian"),
      search_in: z
        .enum(["hadith", "translate", "explanation"])
        .optional()
        .default("hadith")
        .describe("Where to search: 'hadith' (متن عربی), 'translate' (ترجمه فارسی), or 'explanation' (شرح)"),
      search_type: z
        .enum(["and", "or"])
        .optional()
        .default("and")
        .describe("Match all words ('and') or any word ('or')"),
      search_area: z
        .enum(["all", "text", "document"])
        .optional()
        .default("all")
        .describe("Search in full hadith ('all'), matn only ('text'), or sanad/chain only ('document')"),
      book: z
        .union([z.number().int(), z.string()])
        .optional()
        .describe("Filter by book ID (e.g. 1348 for الکافی) or Persian/Arabic book name (e.g. 'کافی', 'نهج البلاغة', 'بحار')"),
      speaker: z
        .union([z.number().int(), z.string()])
        .optional()
        .describe("Filter by speaker/Infallible ID or name (e.g. 'امام صادق', 'پیامبر', 'امام علی', 'Imam Ali', or ID 1..17)"),
      speaker_roles: z
        .array(z.number().int().min(1).max(4))
        .optional()
        .default([2, 3])
        .describe("Speaker role IDs: 1=راوی معصوم, 2=صادر کننده, 3=قائل, 4=درباره معصوم"),
      century: z
        .number()
        .int()
        .min(1)
        .max(14)
        .optional()
        .describe("Filter by author's Hijri century (1..12 or 14)"),
      flexible_stem: z
        .boolean()
        .optional()
        .default(true)
        .describe("Enable stem-based matching (هم‌خانواده/ریشه‌یابی)"),
      flexible_root: z
        .boolean()
        .optional()
        .default(false)
        .describe("Enable Arabic root-based matching (هم‌ریشه)"),
      page: z.number().int().min(1).optional().default(1).describe("Page number (1-based)"),
      page_size: z
        .number()
        .int()
        .min(1)
        .max(30)
        .optional()
        .default(10)
        .describe("Results per page (max 30)"),
    },
    async (args) => {
      try {
        let bookList: number[] | undefined;
        let resolvedBookNote = "";

        if (args.book !== undefined) {
          if (typeof args.book === "number") {
            bookList = [args.book];
          } else {
            const matched = await client.resolveBookIdsByName(args.book);
            if (matched.length === 0) {
              return errText(`No book found matching "${args.book}". Use list_sources to browse available books.`);
            }
            bookList = matched.slice(0, 10).map((b) => b.id);
            resolvedBookNote = `کتاب‌های فیلترشده: ${matched
              .slice(0, 5)
              .map((b) => `${b.mainTitle} [${b.id}]`)
              .join("، ")}${matched.length > 5 ? ` و ${matched.length - 5} مورد دیگر` : ""}`;
          }
        }

        let qaelList: Array<{ qaelId: number; roleId: number[] }> | undefined;
        let resolvedSpeakerNote = "";
        if (args.speaker !== undefined) {
          const sp = resolveSpeakerId(args.speaker);
          if (!sp) {
            return errText(
              `Unknown speaker "${args.speaker}". Valid examples: پیامبر، امام علی، امام صادق، امام رضا، یا شناسه عددی.`
            );
          }
          qaelList = [{ qaelId: sp.id, roleId: args.speaker_roles }];
          resolvedSpeakerNote = `گوینده/معصوم: ${sp.title} [${sp.id}]`;
        }

        const req: SearchHadithRequest = {
          text: args.query,
          searchIn: args.search_in,
          searchType: args.search_type,
          searchArea: args.search_area,
          bookList,
          qaelList,
          centuryList: args.century ? [args.century] : undefined,
          flexibleForStem: args.flexible_stem,
          flexibleForRoot: args.flexible_root,
          pageNumber: args.page,
          pageSize: args.page_size,
        };

        const data = await client.searchHadith(req);
        const total =
          args.search_in === "translate"
            ? data.translateCount || data.hadithCount
            : args.search_in === "explanation"
              ? data.explanationCount || data.hadithCount
              : data.hadithCount || data.translateCount || data.explanationCount;

        const headerLines = [
          `نتایج جستجو برای «${args.query}» (بخش: ${args.search_in})`,
          `تعداد کل نتایج: ${total} | صفحه ${args.page} (نمایش ${data.resultList.length} مورد)`,
        ];
        if (resolvedBookNote) headerLines.push(resolvedBookNote);
        if (resolvedSpeakerNote) headerLines.push(resolvedSpeakerNote);

        if (data.resultList.length === 0) {
          return okText(`${headerLines.join("\n")}\n\nهیچ حدیثی با این مشخصات یافت نشد.`);
        }

        const startIdx = (args.page - 1) * args.page_size + 1;
        const body = data.resultList
          .map((item, i) => formatHadithSummary(item, startIdx + i))
          .join("\n\n---\n\n");

        const topFacets: string[] = [];
        if (data.facetList?.bookInfo && data.facetList.bookInfo.length > 0) {
          const books = data.facetList.bookInfo
            .slice(0, 5)
            .map((b) => `${b.title} (${b.count})`)
            .join("، ");
          topFacets.push(`پرتکرارترین کتب: ${books}`);
        }
        if (data.facetList?.qaelList && data.facetList.qaelList.length > 0) {
          const qaels = data.facetList.qaelList
            .slice(0, 5)
            .map((q) => `${q.title} (${q.count})`)
            .join("، ");
          topFacets.push(`پرتکرارترین معصومان: ${qaels}`);
        }

        const footer = topFacets.length > 0 ? `\n\n**آمار دسته‌بندی:**\n${topFacets.join("\n")}` : "";
        return okText(`${headerLines.join("\n")}\n\n${body}${footer}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 2. get_hadith
  server.tool(
    "get_hadith",
    "Get full details of a specific hadith by its hadithId, including clean Arabic matn & sanad, Quranic ayah references, book/volume/page citation, parallel sources (تکراری‌ها), and optionally Persian translations, explanations (شرح), and Rijal chain grading.",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId from Jame' al-Ahadith"),
      include_translations: z
        .boolean()
        .optional()
        .default(true)
        .describe("Include Persian translations"),
      include_explanations: z
        .boolean()
        .optional()
        .default(false)
        .describe("Include commentaries/explanations (شرح)"),
      include_rijal: z
        .boolean()
        .optional()
        .default(false)
        .describe("Include narrator chain & Rijal grading (بررسی سندی و رجالی)"),
    },
    async (args) => {
      try {
        const [item, translations, explanations, rijal] = await Promise.all([
          client.getHadithById(args.hadith_id),
          args.include_translations ? client.getTranslations(args.hadith_id) : Promise.resolve([]),
          args.include_explanations ? client.getExplanations(args.hadith_id) : Promise.resolve([]),
          args.include_rijal ? client.getRijal(args.hadith_id) : Promise.resolve(null),
        ]);

        if (!item) {
          return errText(`Hadith with ID ${args.hadith_id} was not found.`);
        }

        const sections: string[] = [formatHadithSummary(item)];

        if (item.groupTogetherList && item.groupTogetherList.length > 1) {
          const parallels = item.groupTogetherList
            .map((g) => `[${g.hadithId}] ${g.sourceShortTitle || g.sourceMainTitle} (ج ${g.vol}، ص ${g.pageNum})`)
            .join("\n- ");
          sections.push(`**نقل‌های هم‌گروه در سایر کتب (${item.groupTogetherList.length}):**\n- ${parallels}`);
        }

        if (args.include_translations) {
          if (translations.length > 0) {
            const trText = translations
              .map(
                (t, i) =>
                  `${i + 1}. **${t.sourceShortTitle || t.sourceMainTitle}**${t.vol ? ` (ج ${t.vol}، ص ${t.pageNum})` : ""}:\n${stripHtml(t.text)}`
              )
              .join("\n\n");
            sections.push(`**ترجمه‌ها (${translations.length}):**\n${trText}`);
          } else {
            sections.push("**ترجمه‌ها:** ترجمه‌ای برای این حدیث ثبت نشده است.");
          }
        }

        if (args.include_explanations) {
          if (explanations.length > 0) {
            const exText = explanations
              .map(
                (e, i) =>
                  `${i + 1}. **${e.sourceShortTitle || e.sourceMainTitle}** (${e.authorTitle ?? ""}):\n${stripHtml(e.text)}`
              )
              .join("\n\n");
            sections.push(`**شروح (${explanations.length}):**\n${exText}`);
          } else {
            sections.push("**شروح:** شرحی برای این حدیث ثبت نشده است.");
          }
        }

        if (args.include_rijal) {
          if (rijal?.sanadList && rijal.sanadList.length > 0) {
            const sanadLines: string[] = [];
            rijal.sanadList.forEach((s, idx) => {
              const steps = (s.sanad ?? [])
                .filter((st) => st.type !== 1)
                .map((st) => {
                  const hints = (st.raviList ?? [])
                    .map((r) => r.hint || `#${r.raviId}`)
                    .join(" ؛ ");
                  return hints ? `${st.title} → [${hints}]` : st.title;
                });
              sanadLines.push(`سند ${idx + 1}: ${steps.join(" ← ")}`);
            });
            sections.push(`**بررسی سندی و رجالی:**\n${sanadLines.join("\n")}`);
          } else {
            sections.push("**بررسی سندی و رجالی:** اطلاعات رجالی برای این حدیث ثبت نشده است.");
          }
        }

        return okText(sections.join("\n\n"));
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 3. get_hadith_translations
  server.tool(
    "get_hadith_translations",
    "Fetch all available Persian translations for a given hadithId.",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId"),
    },
    async ({ hadith_id }) => {
      try {
        const list = await client.getTranslations(hadith_id);
        if (list.length === 0) {
          return okText(`هیچ ترجمه‌ای برای حدیث ${hadith_id} یافت نشد.`);
        }
        const out = list
          .map(
            (t, i) =>
              `${i + 1}. **${t.sourceMainTitle}**${t.vol ? ` (ج ${t.vol}، ص ${t.pageNum})` : ""}\n${stripHtml(t.text)}`
          )
          .join("\n\n---\n\n");
        return okText(`ترجمه‌های حدیث [${hadith_id}] (${list.length} مورد):\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 4. get_hadith_explanations
  server.tool(
    "get_hadith_explanations",
    "Fetch scholarly commentaries and explanations (شرح حدیث مثل مرآة العقول، شرح نهج البلاغه و...) for a given hadithId.",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId"),
    },
    async ({ hadith_id }) => {
      try {
        const list = await client.getExplanations(hadith_id);
        if (list.length === 0) {
          return okText(`هیچ شرحی برای حدیث ${hadith_id} یافت نشد.`);
        }
        const out = list
          .map(
            (e, i) =>
              `${i + 1}. **${e.sourceMainTitle}** (${e.authorTitle ?? "مؤلف نامشخص"})${e.vol ? ` — ج ${e.vol}، ص ${e.pageNum}` : ""}\n${stripHtml(e.text)}`
          )
          .join("\n\n---\n\n");
        return okText(`شروح حدیث [${hadith_id}] (${list.length} مورد):\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 5. get_hadith_rijal
  server.tool(
    "get_hadith_rijal",
    "Get the narrator chain (اسناد) and Rijal evaluation/grading (وثاقت و مذهب راویان) for a hadithId.",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId"),
    },
    async ({ hadith_id }) => {
      try {
        const rijal = await client.getRijal(hadith_id);
        if (!rijal?.sanadList || rijal.sanadList.length === 0) {
          return okText(`اطلاعات رجالی و سندی برای حدیث ${hadith_id} در پایگاه نور ثبت نشده است.`);
        }
        const blocks = rijal.sanadList.map((entry, idx) => {
          const steps = (entry.sanad ?? [])
            .filter((s) => s.type !== 1)
            .map((s, sIdx) => {
              const ravis = (s.raviList ?? [])
                .map((r) => `  • [${r.raviId}] ${r.hint || "بدون توضیح رجالی"}`)
                .join("\n");
              return `${sIdx + 1}. **${s.title}**${ravis ? `\n${ravis}` : ""}`;
            });
          return `### سند ${idx + 1}\n${steps.join("\n")}`;
        });
        return okText(
          `بررسی رجالی حدیث [${hadith_id}] (${formatHadithUrl(hadith_id, "rejal")}):\n\n${blocks.join("\n\n")}`
        );
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 6. get_related_hadiths
  server.tool(
    "get_related_hadiths",
    "Find similar or topically related hadiths (احادیث مشابه یا مرتبط موضوعی) for a given hadithId.",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId"),
      mode: z
        .enum(["similar", "related"])
        .optional()
        .default("similar")
        .describe("'similar' for textually similar narrations with similarity %, 'related' for topically related hadiths"),
      page: z.number().int().min(1).optional().default(1).describe("Page number (for 'related' mode)"),
      page_size: z.number().int().min(1).max(30).optional().default(10).describe("Max items to return"),
    },
    async ({ hadith_id, mode, page, page_size }) => {
      try {
        if (mode === "similar") {
          const list = await client.getSimilarHadiths(hadith_id);
          if (list.length === 0) {
            return okText(`حدیث مشابهی برای [${hadith_id}] یافت نشد.`);
          }
          const sliced = list.slice(0, page_size);
          const out = sliced
            .map((s, i) => {
              const txt = stripHtml(s.text || s.shortText || "");
              const pct = s.relatedPercent !== undefined ? ` (تشابه: ${s.relatedPercent}%)` : "";
              const src = s.bookTitle || s.sourceMainTitle || `منبع ${s.sourceId ?? ""}`;
              return `${i + 1}. **[${s.hadithId}] ${src}**${s.vol ? ` ج ${s.vol} ص ${s.pageNum}` : ""}${pct}\n${txt}\nلینک: ${formatHadithUrl(s.hadithId)}`;
            })
            .join("\n\n---\n\n");
          return okText(`احادیث مشابه [${hadith_id}] (نمایش ${sliced.length} از ${list.length}):\n\n${out}`);
        } else {
          const rel = await client.getRelatedHadiths(hadith_id, page, page_size);
          const list = rel.data ?? [];
          if (list.length === 0) {
            return okText(`حدیث مرتبطی برای [${hadith_id}] یافت نشد.`);
          }
          const out = list.map((item, i) => formatHadithSummary(item, i + 1)).join("\n\n---\n\n");
          return okText(`احادیث مرتبط موضوعی با [${hadith_id}]:\n\n${out}`);
        }
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 7. get_hadith_in_books
  server.tool(
    "get_hadith_in_books",
    "Find citations and occurrences of a hadith across Islamic library books in Noorlib (استناد حدیث در کتب کتابخانه نور).",
    {
      hadith_id: z.number().int().positive().describe("Numeric hadithId"),
      page: z.number().int().min(1).optional().default(1).describe("Page number"),
      page_size: z.number().int().min(1).max(20).optional().default(10).describe("Results per page"),
    },
    async ({ hadith_id, page, page_size }) => {
      try {
        const res = await client.getHadithInBooks(hadith_id, page, page_size);
        const results = res.results ?? [];
        if (results.length === 0) {
          return okText(`موردی از نقل این حدیث [${hadith_id}] در کتب کتابخانه نور یافت نشد.`);
        }
        const out = results
          .map(
            (r, i) =>
              `${i + 1}. **${r.title}**\n${stripHtml(r.text)}${r.url ? `\nلینک نورلایب: ${r.url}` : ""}`
          )
          .join("\n\n---\n\n");
        return okText(`موارد ذکر حدیث [${hadith_id}] در کتب نورلایب:\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 8. list_sources
  server.tool(
    "list_sources",
    "List or search the 199 hadith source books in Jame' al-Ahadith (such as الکافی, بحار الأنوار, وسائل الشیعة, نهج البلاغة) to find sourceId, author, and hadith count.",
    {
      query: z.string().optional().describe("Filter by Persian/Arabic book title or author name"),
      detailed: z
        .boolean()
        .optional()
        .default(false)
        .describe("If true, fetch publisher/year/WikiNoor metadata via Elastic SourceList"),
      limit: z.number().int().min(1).max(50).optional().default(20).describe("Max books to return"),
    },
    async ({ query, detailed, limit }) => {
      try {
        if (detailed) {
          const res = await client.searchDetailedSources(query, 1, limit);
          const list = res.resultList ?? [];
          if (list.length === 0) {
            return okText(`کتابی با عنوان «${query ?? ""}» یافت نشد.`);
          }
          const out = list
            .map(
              (b, i) =>
                `${i + 1}. **[${b.id}] ${b.title}** (${b.shortTitle ?? ""})\n   مؤلف: ${b.author ?? "-"} | ناشر: ${b.publisher ?? "-"} (${b.publishPlace ?? ""} ${b.publishYear ?? ""})${b.wikinoorUrl ? `\n   ویکی‌نور: ${b.wikinoorUrl}` : ""}`
            )
            .join("\n\n");
          return okText(`فهرست تفصیلی منابع (${list.length}):\n\n${out}`);
        }

        const sources = query ? await client.resolveBookIdsByName(query) : await client.getSourceList();
        if (sources.length === 0) {
          return okText(`کتابی با عنوان «${query ?? ""}» یافت نشد.`);
        }
        const sliced = sources.slice(0, limit);
        const out = sliced
          .map(
            (s, i) =>
              `${i + 1}. **[${s.id}] ${s.mainTitle}** — ${s.authorTitle ?? ""} (${s.hadithCount ?? 0} حدیث)`
          )
          .join("\n");
        return okText(`منابع حدیثی (نمایش ${sliced.length} از ${sources.length}):\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 9. browse_book_toc
  server.tool(
    "browse_book_toc",
    "Browse the hierarchical Table of Contents (فهرست ابواب کتاب) of a hadith book by source_id, drill down into a toc_id, or list all hadiths inside a specific chapter/bab.",
    {
      source_id: z.number().int().positive().optional().describe("Book sourceId (e.g. 1348 for الکافی)"),
      toc_id: z.number().int().positive().optional().describe("TOC node ID to expand sub-chapters or fetch hadiths"),
      list_hadiths: z
        .boolean()
        .optional()
        .default(false)
        .describe("When true with toc_id, returns the actual hadiths inside that chapter instead of sub-chapters"),
      page: z.number().int().min(1).optional().default(1).describe("Page number when list_hadiths=true"),
      page_size: z.number().int().min(1).max(30).optional().default(10).describe("Page size when list_hadiths=true"),
    },
    async ({ source_id, toc_id, list_hadiths, page, page_size }) => {
      try {
        if (!source_id && !toc_id) {
          return errText("Please provide either source_id (to list top-level chapters) or toc_id.");
        }

        if (toc_id && list_hadiths) {
          const { items, totalCount } = await client.getSameTocHadiths(toc_id, page, page_size);
          if (items.length === 0) {
            return okText(`حدیثی در زیرمجموعه باب ${toc_id} یافت نشد.`);
          }
          const out = items.map((h, i) => formatHadithSummary(h, (page - 1) * page_size + i + 1)).join("\n\n---\n\n");
          return okText(`احادیث باب [${toc_id}] (تعداد کل: ${totalCount} | صفحه ${page}):\n\n${out}`);
        }

        const nodes = toc_id ? await client.getTocByToc(toc_id) : await client.getTocBySource(source_id!);
        if (nodes.length === 0) {
          return okText(
            toc_id
              ? `زیرمجموعه‌ای برای باب ${toc_id} وجود ندارد (احتمالاً برگ درخت است؛ از list_hadiths: true استفاده کنید).`
              : `فهرستی برای منبع ${source_id} یافت نشد.`
          );
        }

        const out = nodes
          .map(
            (n, i) =>
              `${i + 1}. **[toc_id=${n.id}] ${stripHtml(n.title)}** — ${n.hadithCount ?? 0} حدیث${n.childCount ? ` | ${n.childCount} زیرفصل` : ""}`
          )
          .join("\n");
        return okText(`فهرست ابواب (${nodes.length} مورد):\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 10. autocomplete_hadith
  server.tool(
    "autocomplete_hadith",
    "Get autocomplete phrase suggestions (پیشنهاد عبارت حدیثی) for a partial Arabic or Persian hadith phrase.",
    {
      phrase: z.string().min(2).describe("Partial hadith phrase (at least 2 characters)"),
      count: z.number().int().min(1).max(20).optional().default(10).describe("Number of suggestions"),
    },
    async ({ phrase, count }) => {
      try {
        const suggestions = await client.getAutoComplete(phrase, count);
        if (suggestions.length === 0) {
          return okText(`پیشنهادی برای «${phrase}» یافت نشد.`);
        }
        const out = suggestions.map((s, i) => `${i + 1}. ${stripHtml(s.key)}`).join("\n");
        return okText(`پیشنهادهای جستجو برای «${phrase}»:\n\n${out}`);
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // 11. get_daily_hadith_and_stats
  server.tool(
    "get_daily_hadith_and_stats",
    "Get the featured Daily Hadith (حدیث روز) and corpus-wide statistics from Jame' al-Ahadith.",
    {},
    async () => {
      try {
        const [daily, stats] = await Promise.all([client.getDailyHadith(), client.getStatistics()]);
        const lines: string[] = [
          "**آمار پایگاه جامع الاحادیث نور:**",
          `- تعداد کل احادیث: ${stats.countHadith.toLocaleString("en-US")}`,
          `- تعداد کتب حدیثی: ${stats.countBook.toLocaleString("en-US")}`,
          `- تعداد کتب ترجمه: ${stats.countTranslateBook.toLocaleString("en-US")}`,
          `- تعداد کتب شرح: ${stats.countExplanationBook.toLocaleString("en-US")}`,
        ];

        if (daily) {
          const parsed = parseHadithXml(daily.hadithShortText || "");
          lines.push("", `**حدیث روز [${daily.hadithId}]:**`);
          if (daily.qael) lines.push(`- گوینده: ${daily.qael}`);
          if (daily.bookTitle) {
            lines.push(`- منبع: ${daily.bookTitle}${daily.vol ? ` ج ${daily.vol} ص ${daily.pageNum}` : ""}`);
          }
          if (parsed.sanad) lines.push(`- سند: ${parsed.sanad}`);
          lines.push(`- متن: ${parsed.matn || parsed.fullText}`);
          if (daily.translateShortText) {
            lines.push(`- ترجمه: ${stripHtml(daily.translateShortText)}`);
          }
          lines.push(`- لینک: ${formatHadithUrl(daily.hadithId)}`);
        }

        return okText(lines.join("\n"));
      } catch (err) {
        return errText(err instanceof Error ? err.message : String(err));
      }
    }
  );

  // Resources
  server.resource("speakers-reference", "inoor://reference/speakers", async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(
          {
            speakers: QAEL_LIST,
            roles: QAEL_ROLES,
            centuries: CENTURIES,
          },
          null,
          2
        ),
      },
    ],
  }));

  server.resource("corpus-statistics", "inoor://reference/statistics", async (uri) => {
    const stats = await client.getStatistics();
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(stats, null, 2),
        },
      ],
    };
  });

  server.resource("sources-catalog", "inoor://reference/sources", async (uri) => {
    const sources = await client.getSourceList();
    return {
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(sources, null, 2),
        },
      ],
    };
  });

  // Prompts
  server.prompt(
    "hadith_research",
    "Conduct structured Shia hadith research on a topic using Jame' al-Ahadith",
    {
      topic: z.string().describe("Topic or keywords to research"),
      speaker: z.string().optional().describe("Optional Infallible/speaker filter"),
      book: z.string().optional().describe("Optional book filter (e.g. الکافی)"),
    },
    async ({ topic, speaker, book }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `لطفاً درباره موضوع «${topic}»${speaker ? ` از زبان ${speaker}` : ""}${book ? ` در کتاب ${book}` : ""} در جامع الاحادیث (با ابزارهای search_hadith، get_hadith و get_hadith_rijal) جستجو کن، روایات معتبر و کلیدی را با متن عربی، ترجمه فارسی، آدرس دقیق کتاب/جلد/صفحه و وضعیت سندی خلاصه کن.`,
          },
        },
      ],
    })
  );

  server.prompt(
    "verify_hadith",
    "Verify the authenticity, exact wording, sources, and Rijal chain of a hadith",
    {
      hadith_text_or_id: z.string().describe("Hadith text snippet or numeric hadithId"),
    },
    async ({ hadith_text_or_id }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `لطفاً حدیث «${hadith_text_or_id}» را در جامع الاحادیث نور بررسی و اعتبارسنجی کن: اگر شناسه عددی است با get_hadith و get_hadith_rijal، و اگر متن است با search_hadith پیدایش کن؛ سپس متن دقیق، منابع اصلی (کتاب، جلد، صفحه)، نقل‌های مشابه و ارزیابی سندی را گزارش بده.`,
          },
        },
      ],
    })
  );

  return server;
}
