import type {
  CaseRow,
  DocumentProcessingStatus,
  DocumentRow,
  DocumentValidityStatus,
  ReviewRuleRow,
  ReviewRuleStatus,
} from "@/types/database";
import type { CaseItem, RegulationItem, RuleItem } from "@/types/knowledge";

const VALIDITY_LABEL: Record<DocumentValidityStatus, string> = {
  effective: "现行有效",
  repealed: "已废止",
  pending_verification: "待核验",
  historical: "历史资料",
};

const PROCESSING_LABEL: Record<DocumentProcessingStatus, string> = {
  completed: "已完成",
  pending: "待处理",
  verification_required: "待核验",
  historical_only: "仅供历史研究",
};

const RULE_STATUS_LABEL: Record<ReviewRuleStatus, string> = {
  enabled: "已启用",
  draft: "草稿",
  needs_review: "待完善",
  disabled: "已停用",
};

function displayDate(value: string | null): string {
  return value && value.trim().length > 0 ? value : "待核实";
}

function displayText(value: string | null, fallback = "待核实"): string {
  return value && value.trim().length > 0 ? value : fallback;
}

export function mapDocumentRowToRegulation(row: DocumentRow): RegulationItem {
  return {
    id: row.id,
    name: row.title,
    fileType: row.document_type,
    authority: displayText(row.issuing_authority),
    effectStatus: VALIDITY_LABEL[row.validity_status] ?? row.validity_status,
    effectiveDate: displayDate(row.effective_date),
    articleCount:
      row.article_count === null || Number.isNaN(row.article_count)
        ? "待核实"
        : String(row.article_count),
    processStatus:
      PROCESSING_LABEL[row.processing_status] ?? row.processing_status,
    source: row.source_url ? "官方来源" : "数据库记录",
    detail: {
      summary: displayText(row.notes, row.title),
      notes: displayText(row.notes, "暂无补充说明。"),
    },
  };
}

export function mapCaseRowToKnowledgeCase(row: CaseRow): CaseItem {
  const isDemoUnverified = row.source_status === "demo_unverified";

  return {
    id: row.id,
    name: row.title,
    publisher: displayText(row.publishing_authority),
    policyType: row.policy_type,
    riskType: row.risk_type,
    result: displayText(row.conclusion, "暂无结论"),
    publishedAt: displayDate(row.publish_date),
    sourceStatus: isDemoUnverified
      ? "演示数据，尚未核验"
      : row.source_status,
    detail: {
      problemClause: displayText(row.policy_clause, "暂无问题条款摘要。"),
      reviewStandard: displayText(row.applicable_rule, "暂无审查标准摘要。"),
      rectification: displayText(row.rectification, "暂无整改信息。"),
      derivedRule: displayText(row.applicable_rule, "暂无可提炼规则。"),
    },
  };
}

export function mapReviewRuleRowToRule(row: ReviewRuleRow): RuleItem {
  return {
    id: row.id,
    code: row.rule_code,
    name: row.rule_name,
    category: row.review_category,
    riskType: row.risk_type,
    defaultRiskLevel: row.default_risk_level,
    keywords: row.keywords ?? [],
    status: RULE_STATUS_LABEL[row.status] ?? row.status,
    detail: {
      prohibitedBehavior: displayText(
        row.prohibited_conduct,
        "暂无禁止或高风险行为说明。",
      ),
      applicableConditions: displayText(row.conditions, "暂无适用条件说明。"),
      exceptions: displayText(row.exceptions, "暂无例外情形说明。"),
      factsToVerify:
        row.required_facts && row.required_facts.length > 0
          ? row.required_facts.join("；")
          : "暂无需要核实的事实。",
      suggestionTemplate: displayText(
        row.revision_guidance,
        "暂无修改建议模板。",
      ),
      relatedRegulations: displayText(row.legal_basis, "暂无关联规范。"),
      relatedCases: "暂无关联案例。",
    },
  };
}

export function validitySortRank(status: DocumentValidityStatus): number {
  switch (status) {
    case "effective":
      return 0;
    case "pending_verification":
      return 1;
    case "historical":
      return 2;
    case "repealed":
      return 3;
    default:
      return 9;
  }
}
