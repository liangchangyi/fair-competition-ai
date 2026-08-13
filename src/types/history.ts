export type ReviewStatus =
  | "草稿"
  | "处理中"
  | "已完成"
  | "待补充资料"
  | "审查失败";

export type OverallRisk =
  | "较高"
  | "中等"
  | "不确定"
  | "较低"
  | "分析中"
  | "未生成"
  | "证据不足";

export type PolicyType =
  | "财政奖励"
  | "政府采购"
  | "招商引资"
  | "行业管理"
  | "市场准入"
  | "其他"
  | "未分类";

export type HistorySortOption =
  | "created-desc"
  | "created-asc"
  | "risk-desc";

export type HistoryStat = {
  id: string;
  label: string;
  count: number;
  description: string;
};

export type HistoryRiskResult = {
  sequenceNumber: number;
  originalClause: string;
  riskType: string;
  reviewCategory: string;
  riskLevel: string;
  analysis: string | null;
  legalBasis: string | null;
  exceptionAnalysis: string | null;
  missingFacts: readonly string[];
  revisionSuggestion: string | null;
  citationSummaries: readonly string[];
};

import type { HumanReviewStatus } from "@/types/human-review";

export type HistoryRecordDetail = {
  updatedAt: string;
  completedAt: string | null;
  failedAt: string | null;
  scopeStatus: string;
  scopeReason: string | null;
  citationCount: number;
  overallConclusion: string | null;
  errorMessage: string | null;
  modelProvider: string | null;
  modelName: string | null;
  promptVersion: string | null;
  riskResults: readonly HistoryRiskResult[];
  resultsUnavailable: boolean;
  payloadSummary: string | null;
  factualGaps: readonly string[];
  sourceCount: number;
  humanReviewStatus: HumanReviewStatus;
  humanReviewNote: string;
  humanReviewedAt: string | null;
};

export type HistoryRecord = {
  /** 数据库任务 UUID，仅供内部使用，不向用户展示 */
  id: string;
  /** 对外展示的任务编号（task_code） */
  taskId: string;
  policyName: string;
  authority: string;
  createdAt: string;
  status: ReviewStatus;
  overallRisk: OverallRisk;
  riskClauseCount: number;
  missingFactCount: number;
  policyType: PolicyType;
  detail: HistoryRecordDetail;
};
