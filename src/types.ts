export interface ApiEnvelope<T> {
  isSuccess: boolean;
  data: T;
  statusCode?: number;
  status?: number;
  message?: string | null;
  exception?: unknown;
  totalCount?: number;
}

export interface TocInfoEntry {
  id: number;
  order?: number;
  sourceId?: number;
  levelNum?: number;
  hadithCount?: number;
  childCount?: number;
  title: string;
  parentId?: number;
}

export interface QaelEntry {
  order?: number;
  id: number;
  roleId?: number;
  qaelRoleId?: number;
  title: string;
  roleTitle?: string;
}

export interface GroupTogetherItem {
  hadithId: number;
  vol: number;
  pageNum: number;
  sourceId: number;
  sourceMainTitle: string;
  sourceShortTitle?: string;
  centuryId?: number;
  groupId?: number;
  groupHadithCount?: number;
}

export interface TranslationItem {
  id: string | number;
  sourceMainTitle: string;
  sourceShortTitle?: string;
  authorTitle?: string;
  hadithId: string | number;
  text: string;
  shortText?: string;
  sourceId?: number;
  vol?: number;
  pageNum?: number;
  commentary?: string | null;
}

export interface ExplanationItem {
  id: string | number;
  sourceMainTitle: string;
  sourceShortTitle?: string;
  authorTitle?: string;
  hadithId: string | number;
  text: string;
  sourceId?: number;
  vol?: number;
  pageNum?: number;
}

export interface HadithItem {
  id?: number;
  hadithId: number;
  sourceId: number;
  bookTitle: string;
  bookTitleShort?: string;
  authorTitle?: string;
  vol?: number;
  pageNum?: number;
  hadithNum?: number | string;
  text: string;
  shortText?: string | null;
  textSample?: string | null;
  textNoErab?: string | null;
  highLight?: string[];
  noorLibLink?: string | null;
  hasTranslate?: boolean;
  hasExplanation?: boolean;
  hasSimilar?: boolean;
  hasFamily?: boolean;
  translateCount?: number;
  explanationCount?: number;
  groupHadithCount?: number;
  hadithInbookCount?: number;
  hadithRelatedCount?: number;
  hadithSameTocCount?: number;
  tocInfo?: TocInfoEntry[];
  qaelList?: QaelEntry[] | null;
  qaelTitleList?: string[];
  groupTogetherList?: GroupTogetherItem[];
  translateList?: TranslationItem[];
  explanationList?: ExplanationItem[];
}

export interface FacetItem {
  id: number;
  order?: number;
  title: string;
  count: number;
}

export interface SearchHadithRequest {
  text: string;
  searchIn?: "hadith" | "translate" | "explanation";
  searchType?: "and" | "or";
  searchArea?: "all" | "text" | "document";
  bookList?: number[];
  qaelList?: Array<{ qaelId: number; roleId: number[] }>;
  centuryList?: number[];
  tocInfo?: number[];
  bookJeldNumber?: number;
  bookPageNumber?: number;
  flexibleForStem?: boolean;
  flexibleForRoot?: boolean;
  flexibleForLetter?: boolean;
  isErab?: boolean;
  searchInText?: boolean;
  pageNumber: number;
  pageSize: number;
  sortColumn?: string;
  sortDirection?: string;
}

export interface SearchHadithData {
  isOtherAnswer?: boolean;
  explanationCount: number;
  translateCount: number;
  hadithCount: number;
  duration?: number;
  groupCount?: number;
  facetList?: {
    qaelList?: FacetItem[];
    bookInfo?: FacetItem[];
    centuryInfo?: FacetItem[];
    formatList?: FacetItem[];
    [key: string]: unknown;
  };
  resultList: HadithItem[];
}

export interface RaviInfo {
  raviId: number;
  hint?: string;
}

export interface SanadStep {
  order: number;
  type: number;
  title: string;
  raviList?: RaviInfo[];
}

export interface RejalResponse {
  sanadList?: Array<{
    sanad?: SanadStep[];
  }>;
}

export interface SimilarHadithItem {
  id?: number;
  hadithId: string | number;
  relatedPercent?: number;
  sourceId?: number;
  bookTitle?: string;
  sourceMainTitle?: string;
  vol?: number;
  pageNum?: number;
  text?: string;
  shortText?: string;
}

export interface RelatedHadithResponse {
  data?: HadithItem[];
  totalCount?: number;
}

export interface HadithInBookResult {
  hadithId: number;
  paragID?: string;
  text: string;
  title: string;
  url?: string;
}

export interface HadithInBookResponse {
  results?: HadithInBookResult[];
  totalCount?: number;
  facets?: Record<string, unknown>;
}

export interface SourceItem {
  id: number;
  mainTitle: string;
  title: string;
  groupTitle?: string;
  orderNum?: number;
  sampleWord?: string;
  authorTitle?: string;
  hadithCount?: number;
}

export interface ElasticSourceItem {
  id: string | number;
  title: string;
  shortTitle?: string;
  author?: string;
  publisher?: string;
  publishPlace?: string;
  publishYear?: string;
  jeldCount?: number;
  wikinoorUrl?: string | null;
  noorlibUrl?: string | null;
}

export interface ElasticSourceResponse {
  resultList?: ElasticSourceItem[];
  totalCount?: number;
}

export interface TocNode {
  id: number;
  sourceId: number;
  parentId?: number | null;
  title: string;
  sampleTitle?: string;
  levelNum: number;
  hadithCount?: number;
  childCount?: number;
  isToc?: number;
}

export interface AutoCompleteItem {
  type?: string;
  key: string;
  id?: string | number;
}

export interface DailyHadithData {
  hadithId: number;
  translateId?: number;
  qael?: string;
  hadithShortText?: string;
  translateShortText?: string;
  bookTitle?: string;
  vol?: number;
  pageNum?: number;
}

export interface StatisticsData {
  countHadith: number;
  countExplanationBook: number;
  countTranslateBook: number;
  countBook: number;
}
