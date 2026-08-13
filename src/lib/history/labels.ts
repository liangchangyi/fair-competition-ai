import type { OverallRisk, PolicyType, ReviewStatus } from "@/types/history";

export function mapReviewStatusLabel(status: string): ReviewStatus {
  switch (status) {
    case "draft":
      return "草稿";
    case "processing":
      return "处理中";
    case "completed":
      return "已完成";
    case "needs_information":
      return "待补充资料";
    case "failed":
      return "审查失败";
    default:
      return "草稿";
  }
}

export function mapOverallRiskLabel(risk: string | null): OverallRisk {
  switch (risk) {
    case "low":
      return "较低";
    case "medium":
      return "中等";
    case "high":
      return "较高";
    case "uncertain":
      return "不确定";
    case "analyzing":
      return "分析中";
    case "not_generated":
      return "未生成";
    case "insufficient_evidence":
      return "证据不足";
    case null:
      return "未生成";
    default:
      return "未生成";
  }
}

export function mapScopeStatusLabel(scope: string | null): string {
  switch (scope) {
    case "in_scope":
      return "属于审查范围";
    case "out_of_scope":
      return "不属于审查范围";
    case "uncertain":
      return "范围待确认";
    case null:
      return "尚未判断";
    default:
      return "尚未判断";
  }
}

export function mapPolicyTypeLabel(policyType: string | null): PolicyType {
  switch (policyType) {
    case "financial_reward":
      return "财政奖励";
    case "government_procurement":
      return "政府采购";
    case "investment_promotion":
      return "招商引资";
    case "industry_management":
      return "行业管理";
    case "market_access":
      return "市场准入";
    case "other":
      return "其他";
    case null:
      return "未分类";
    default:
      return "未分类";
  }
}

export function mapRiskLevelLabel(level: string): string {
  switch (level) {
    case "low":
      return "较低";
    case "medium":
      return "中等";
    case "high":
      return "较高";
    case "uncertain":
      return "不确定";
    default:
      return "不确定";
  }
}

export const OVERALL_RISK_SORT_RANK: Record<OverallRisk, number> = {
  较高: 7,
  中等: 6,
  证据不足: 5,
  不确定: 4,
  分析中: 3,
  较低: 2,
  未生成: 1,
};
