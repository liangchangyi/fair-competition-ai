import type { HumanReviewStatus } from "@/types/human-review";
import { HUMAN_REVIEW_STATUS_OPTIONS } from "@/types/human-review";

export const HISTORY_PAGE_SIZE = 10;
export const HISTORY_SEARCH_MAX_LENGTH = 100;

/** 与 review_tasks.overall_risk 数据库取值一致 */
export const HISTORY_RISK_LEVEL_OPTIONS = [
  "high",
  "medium",
  "low",
  "uncertain",
  "insufficient_evidence",
  "not_generated",
  "analyzing",
] as const;

export type HistoryRiskLevelFilter =
  (typeof HISTORY_RISK_LEVEL_OPTIONS)[number];

export const HISTORY_RANGE_OPTIONS = ["7d", "30d", "90d"] as const;
export type HistoryRangeFilter = (typeof HISTORY_RANGE_OPTIONS)[number];

export const HISTORY_SORT_OPTIONS = [
  "newest",
  "oldest",
  "risk",
  "pending",
] as const;
export type HistoryListSort = (typeof HISTORY_SORT_OPTIONS)[number];

export type HistoryListFilters = {
  q: string;
  reviewStatus: HumanReviewStatus | "";
  riskLevel: HistoryRiskLevelFilter | "";
  range: HistoryRangeFilter | "";
  sort: HistoryListSort;
  page: number;
};

export const DEFAULT_HISTORY_LIST_FILTERS: HistoryListFilters = {
  q: "",
  reviewStatus: "",
  riskLevel: "",
  range: "",
  sort: "newest",
  page: 1,
};

/** 数据库 overall_risk 排序权重（数值越大越靠前） */
export const HISTORY_DB_RISK_SORT_RANK: Record<string, number> = {
  high: 70,
  medium: 60,
  insufficient_evidence: 50,
  uncertain: 40,
  analyzing: 30,
  low: 20,
  not_generated: 10,
};

export const HISTORY_RISK_LEVEL_LABELS: Record<HistoryRiskLevelFilter, string> =
  {
    high: "较高",
    medium: "中等",
    low: "较低",
    uncertain: "不确定",
    insufficient_evidence: "证据不足",
    not_generated: "未生成",
    analyzing: "分析中",
  };

export const HISTORY_SORT_LABELS: Record<HistoryListSort, string> = {
  newest: "最新审查优先",
  oldest: "最早审查优先",
  risk: "高风险优先",
  pending: "待复核优先",
};

export const HISTORY_RANGE_LABELS: Record<HistoryRangeFilter, string> = {
  "7d": "最近7天",
  "30d": "最近30天",
  "90d": "最近90天",
};

function isHistoryRiskLevel(value: string): value is HistoryRiskLevelFilter {
  return (HISTORY_RISK_LEVEL_OPTIONS as readonly string[]).includes(value);
}

function isHistoryRange(value: string): value is HistoryRangeFilter {
  return (HISTORY_RANGE_OPTIONS as readonly string[]).includes(value);
}

function isHistorySort(value: string): value is HistoryListSort {
  return (HISTORY_SORT_OPTIONS as readonly string[]).includes(value);
}

function isHumanReviewStatus(value: string): value is HumanReviewStatus {
  return (HUMAN_REVIEW_STATUS_OPTIONS as readonly string[]).includes(value);
}

/**
 * 转义 ILIKE 通配符，并去掉会破坏 PostgREST or() 语法的字符。
 * 不拼接原始 SQL；仅生成安全的模式字符串供客户端参数化 API 使用。
 */
export function sanitizeHistorySearchTerm(raw: string): string {
  return raw
    .trim()
    .slice(0, HISTORY_SEARCH_MAX_LENGTH)
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/,/g, " ")
    .replace(/"/g, "")
    .replace(/'/g, "");
}

export function parseHistoryListFilters(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): HistoryListFilters {
  const get = (key: string): string => {
    if (input instanceof URLSearchParams) {
      return input.get(key) ?? "";
    }
    const value = input[key];
    if (Array.isArray(value)) return value[0] ?? "";
    return value ?? "";
  };

  const rawQ = get("q").trim().slice(0, HISTORY_SEARCH_MAX_LENGTH);
  const reviewStatusRaw = get("reviewStatus");
  const riskLevelRaw = get("riskLevel");
  const rangeRaw = get("range");
  const sortRaw = get("sort");
  const pageRaw = Number.parseInt(get("page"), 10);

  return {
    q: rawQ,
    reviewStatus: isHumanReviewStatus(reviewStatusRaw) ? reviewStatusRaw : "",
    riskLevel: isHistoryRiskLevel(riskLevelRaw) ? riskLevelRaw : "",
    range: isHistoryRange(rangeRaw) ? rangeRaw : "",
    sort: isHistorySort(sortRaw) ? sortRaw : "newest",
    page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1,
  };
}

export function buildHistoryListSearchParams(
  filters: HistoryListFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  const q = filters.q.trim().slice(0, HISTORY_SEARCH_MAX_LENGTH);
  if (q.length > 0) params.set("q", q);
  if (filters.reviewStatus) params.set("reviewStatus", filters.reviewStatus);
  if (filters.riskLevel) params.set("riskLevel", filters.riskLevel);
  if (filters.range) params.set("range", filters.range);
  if (filters.sort && filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}

export function buildHistoryListHref(filters: HistoryListFilters): string {
  const params = buildHistoryListSearchParams(filters);
  const query = params.toString();
  return query.length > 0 ? `/history?${query}` : "/history";
}

/** 服务端计算时间下界（UTC ISO） */
export function getHistoryRangeStartIso(range: HistoryRangeFilter): string {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return start.toISOString();
}

export function humanReviewSortRank(status: string | null | undefined): number {
  if (status === "pending" || status == null) return 0;
  if (status === "needs_revision") return 1;
  if (status === "confirmed") return 2;
  return 3;
}
