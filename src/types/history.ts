export type ReviewStatus =
  | "已完成"
  | "待补充资料"
  | "处理中"
  | "审查失败";

export type OverallRisk =
  | "较高"
  | "不确定"
  | "较低"
  | "分析中"
  | "未生成";

export type PolicyType =
  | "财政奖励"
  | "政府采购"
  | "招商引资"
  | "行业管理";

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

export type HistoryRiskClause = {
  originalText: string;
  riskTypes: readonly string[];
  riskLevel: string;
  reviewCategory: string;
};

export type HistoryRecordDetail = {
  inScope: string;
  citationCount: number;
  riskClauses: readonly HistoryRiskClause[];
  missingFacts: readonly string[];
  conclusion: string;
  citations: readonly string[];
};

export type HistoryRecord = {
  id: string;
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
