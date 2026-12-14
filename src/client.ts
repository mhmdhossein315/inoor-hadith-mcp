import { BASE_URL, normalizeArabicPersian } from "./constants.js";
import type {
  ApiEnvelope,
  AutoCompleteItem,
  DailyHadithData,
  ElasticSourceResponse,
  ExplanationItem,
  HadithInBookResponse,
  HadithItem,
  RejalResponse,
  RelatedHadithResponse,
  SearchHadithData,
  SearchHadithRequest,
  SimilarHadithItem,
  SourceItem,
  StatisticsData,
  TocNode,
  TranslationItem,
} from "./types.js";

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class InoorApiError extends Error {
  readonly statusCode?: number;
  readonly endpoint: string;

  constructor(message: string, endpoint: string, statusCode?: number) {
    super(message);
    this.name = "InoorApiError";
    this.endpoint = endpoint;
    this.statusCode = statusCode;
  }
}

export class InoorHadithClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private sourceListCache: CacheEntry<SourceItem[]> | null = null;
  private statsCache: CacheEntry<StatisticsData> | null = null;

  constructor(options?: { baseUrl?: string; timeoutMs?: number }) {
    this.baseUrl = options?.baseUrl ?? BASE_URL;
    this.timeoutMs = options?.timeoutMs ?? 20_000;
  }

  private async request<T>(
    endpoint: string,
    init?: RequestInit,
    retries = 1
  ): Promise<ApiEnvelope<T>> {
    const url = `${this.baseUrl}${endpoint}`;
    let lastErr: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const res = await fetch(url, {
          ...init,
          signal: controller.signal,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "User-Agent": "inoor-hadith-mcp/1.0",
            ...(init?.headers ?? {}),
          },
        });

        clearTimeout(timer);

        if (res.status >= 500 && attempt < retries) {
          lastErr = new InoorApiError(`HTTP ${res.status} ${res.statusText}`, endpoint, res.status);
          continue;
        }

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new InoorApiError(
            `HTTP ${res.status} ${res.statusText}${text ? `: ${text.slice(0, 200)}` : ""}`,
            endpoint,
            res.status
          );
        }

        const json = (await res.json()) as ApiEnvelope<T>;
        return json;
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
        const isAbort = err instanceof Error && err.name === "AbortError";
        const isTransient = err instanceof TypeError || isAbort;
        if (isTransient && attempt < retries) {
          continue;
        }
        if (err instanceof InoorApiError) throw err;
        throw new InoorApiError(
          err instanceof Error ? err.message : String(err),
          endpoint
        );
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new InoorApiError("Request failed", endpoint);
  }

  private async get<T>(endpoint: string): Promise<ApiEnvelope<T>> {
    return this.request<T>(endpoint, { method: "GET" });
  }

  private async post<T>(endpoint: string, body: unknown): Promise<ApiEnvelope<T>> {
    return this.request<T>(endpoint, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async searchHadith(params: SearchHadithRequest): Promise<SearchHadithData> {
    const payload: SearchHadithRequest = {
      searchInText: true,
      isErab: true,
      searchIn: "hadith",
      searchType: "and",
      searchArea: "all",
      flexibleForStem: true,
      flexibleForLetter: true,
      flexibleForRoot: false,
      sortColumn: "default",
      sortDirection: "asc",
      ...params,
    };

    const res = await this.post<SearchHadithData>("/api/elastic/v2/ElasticHadithList", payload);
    if (!res.isSuccess || !res.data) {
      throw new InoorApiError(res.message || "Search failed", "/api/elastic/v2/ElasticHadithList");
    }
    return res.data;
  }

  async getHadithById(hadithId: number): Promise<HadithItem | null> {
    const res = await this.post<HadithItem[]>("/api/elastic/ElasticHadithById", {
      hadithId: [hadithId],
    });
    if (!res.isSuccess || !Array.isArray(res.data) || res.data.length === 0) {
      return null;
    }
    return res.data[0];
  }

  async getTranslations(hadithId: number): Promise<TranslationItem[]> {
    const res = await this.get<TranslationItem[]>(`/api/hadith/TranslateList?hadithId=${hadithId}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getExplanations(hadithId: number): Promise<ExplanationItem[]> {
    const res = await this.get<ExplanationItem[]>(`/api/hadith/ExplanationList?hadithId=${hadithId}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getRijal(hadithId: number): Promise<RejalResponse | null> {
    const res = await this.get<RejalResponse>(`/api/hadith/HadithRejalList/v2?hadithId=${hadithId}`);
    if (!res.isSuccess || !res.data || typeof res.data !== "object") {
      return null;
    }
    return res.data;
  }

  async getSimilarHadiths(hadithId: number): Promise<SimilarHadithItem[]> {
    const res = await this.get<SimilarHadithItem[]>(`/api/hadith/HadithSimilarList?hadithId=${hadithId}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getRelatedHadiths(
    hadithId: number,
    pageNumber = 1,
    pageSize = 10
  ): Promise<RelatedHadithResponse> {
    const res = await this.post<RelatedHadithResponse>("/api/elastic/RelatedHadith", {
      hadithId,
      pageNumber,
      pageSize,
    });
    if (!res.isSuccess || !res.data) {
      return { data: [], totalCount: 0 };
    }
    return res.data;
  }

  async getHadithInBooks(
    hadithId: number,
    pageNumber = 1,
    pageSize = 10
  ): Promise<HadithInBookResponse> {
    const res = await this.post<HadithInBookResponse>("/api/elastic/HadithInBook", {
      hadithId,
      pageNumber,
      pageSize,
    });
    if (!res.isSuccess || !res.data) {
      return { results: [], totalCount: 0 };
    }
    return res.data;
  }

  async getSourceList(): Promise<SourceItem[]> {
    const now = Date.now();
    if (this.sourceListCache && this.sourceListCache.expiresAt > now) {
      return this.sourceListCache.value;
    }
    const res = await this.get<SourceItem[]>("/api/hadith/SourceList");
    if (!res.isSuccess || !Array.isArray(res.data)) {
      throw new InoorApiError("Failed to fetch source list", "/api/hadith/SourceList");
    }
    this.sourceListCache = {
      value: res.data,
      expiresAt: now + 60 * 60 * 1000,
    };
    return res.data;
  }

  async resolveBookIdsByName(bookName: string): Promise<SourceItem[]> {
    const sources = await this.getSourceList();
    const norm = normalizeArabicPersian(bookName);
    if (!norm) return [];

    const exact = sources.filter((s) => {
      const titles = [s.mainTitle, s.title, s.groupTitle, s.sampleWord].filter(Boolean) as string[];
      return titles.some((t) => normalizeArabicPersian(t) === norm);
    });
    if (exact.length > 0) return exact;

    return sources.filter((s) => {
      const titles = [s.mainTitle, s.title, s.groupTitle, s.sampleWord].filter(Boolean) as string[];
      return titles.some((t) => normalizeArabicPersian(t).includes(norm));
    });
  }

  async searchDetailedSources(
    bookname?: string,
    pageNumber = 1,
    pageSize = 20
  ): Promise<ElasticSourceResponse> {
    const res = await this.post<ElasticSourceResponse>("/api/elastic/SourceList", {
      bookname: bookname || null,
      pageNumber,
      pageSize,
    });
    if (!res.isSuccess || !res.data) {
      return { resultList: [], totalCount: 0 };
    }
    return res.data;
  }

  async getTocBySource(sourceId: number): Promise<TocNode[]> {
    const res = await this.get<TocNode[]>(`/api/hadith/TocListBySource?sourceId=${sourceId}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getTocByToc(tocId: number): Promise<TocNode[]> {
    const res = await this.get<TocNode[]>(`/api/hadith/TocListByToc?tocId=${tocId}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getSameTocHadiths(
    tocId: number,
    pageNumber = 1,
    pageSize = 10
  ): Promise<{ items: HadithItem[]; totalCount: number }> {
    const res = await this.post<HadithItem[]>("/api/elastic/SameTocHadith", {
      tocId: [tocId],
      pageNumber,
      pageSize,
    });
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return { items: [], totalCount: 0 };
    }
    return { items: res.data, totalCount: res.totalCount ?? res.data.length };
  }

  async getAutoComplete(phrase: string, count = 10): Promise<AutoCompleteItem[]> {
    const qs = new URLSearchParams({ Phrase: phrase, Count: String(count) }).toString();
    const res = await this.get<AutoCompleteItem[]>(`/api/elastic/ElasticAutoComplete?${qs}`);
    if (!res.isSuccess || !Array.isArray(res.data)) {
      return [];
    }
    return res.data;
  }

  async getDailyHadith(): Promise<DailyHadithData | null> {
    const res = await this.get<DailyHadithData>("/api/hadith/DailyHadith");
    if (!res.isSuccess || !res.data) {
      return null;
    }
    return res.data;
  }

  async getStatistics(): Promise<StatisticsData> {
    const now = Date.now();
    if (this.statsCache && this.statsCache.expiresAt > now) {
      return this.statsCache.value;
    }
    const res = await this.get<StatisticsData>("/api/elastic/Statistics");
    if (!res.isSuccess || !res.data) {
      throw new InoorApiError("Failed to fetch statistics", "/api/elastic/Statistics");
    }
    this.statsCache = {
      value: res.data,
      expiresAt: now + 15 * 60 * 1000,
    };
    return res.data;
  }
}
