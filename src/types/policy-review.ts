export type PolicyReviewRiskLevel =
  | "low"
  | "medium"
  | "high"
  | "insufficient_evidence";

export type PolicyReviewItemRiskLevel = "low" | "medium" | "high";

export type PolicyReviewRiskType =
  | "market_access_exit"
  | "free_flow"
  | "operating_cost"
  | "operating_behavior"
  | "exception_review"
  | "procedure"
  | "other";

export type PolicyReviewStandard = {
  title: string;
  description: string;
  citationIds: string[];
};

export type PolicyReviewRiskItem = {
  id: string;
  title: string;
  riskType: PolicyReviewRiskType;
  riskLevel: PolicyReviewItemRiskLevel;
  /** 服务器根据 policySegmentIds 从原文确定性生成；历史结果可能仅有本字段 */
  policyExcerpt: string;
  /** 新结果：模型返回并由服务器校验的政策段落编号 */
  policySegmentIds?: string[];
  issue: string;
  analysis: string;
  citationIds: string[];
  missingFacts: string[];
  recommendation: string;
};

/** 服务器写入的总体风险聚合元数据；模型不得生成或覆盖 */
export type PolicyReviewRiskAssessmentMeta = {
  ruleVersion: string;
  reasonCode:
    | "HAS_HIGH_RISK_ITEM"
    | "HAS_MEDIUM_RISK_ITEM"
    | "UNRESOLVED_EXCEPTION"
    | "HAS_FACTUAL_GAPS"
    | "HAS_LOW_RISK_ITEM"
    | "NO_IDENTIFIED_RISK"
    | "INSUFFICIENT_EVIDENCE";
  counts: {
    high: number;
    medium: number;
    low: number;
  };
};

/** 服务器写入的生成版本与审计追踪元数据；模型不得生成或覆盖 */
export type PolicyReviewGenerationMeta = {
  resultSchemaVersion: string;
  promptVersion: string;
  retrievalVersion: string;
  riskRuleVersion: string;
  model: {
    provider: string;
    name: string;
  };
  embedding: {
    provider: string;
    name: string;
  };
  retrieval: {
    topK: number;
    sourceCount: number;
    citedSourceCount: number;
  };
  generatedAt: string;
};

export type PolicyReviewPayload = {
  overallRisk: PolicyReviewRiskLevel;
  summary: string;
  reviewScope: string;
  knownFacts: string[];
  applicableStandards: PolicyReviewStandard[];
  riskItems: PolicyReviewRiskItem[];
  factualGaps: string[];
  exceptionsToVerify: string[];
  recommendations: string[];
  disclaimer: string;
  citedSourceIds: string[];
  /** 新结果由服务器写入；旧记录可能缺失 */
  riskAssessmentMeta?: PolicyReviewRiskAssessmentMeta;
  /** 新结果由服务器写入；旧记录可能缺失 */
  reviewGenerationMeta?: PolicyReviewGenerationMeta;
};

export type PolicyReviewSource = {
  sourceId: string;
  rank: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentType: string | null;
  issuingAuthority: string | null;
  validityStatus: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  similarity: number;
  sourceUrl: string | null;
  truncated: boolean;
};

export type PolicyReviewMeta = {
  taskId: string;
  taskCode: string;
  retrievedCount: number;
  usedSourceCount: number;
  riskItemCount: number;
  citationCount: number;
  generationProvider: "DeepSeek";
  generationModel: string | null;
  policyTextHash: string;
  policyTextCharCount: number;
  generatedAt: string;
  retrievalPartialDegraded?: boolean;
};

export type PolicyReviewAnalyzeRequest = {
  policyName: string;
  issuingAuthority: string;
  policyType: string;
  policyText: string;
  /** 客户端生成的幂等键；每次主动发起新审查须为新 UUID */
  requestKey: string;
};

export type PolicyReviewTaskStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export type PolicyReviewAnalyzeSuccess = {
  ok: true;
  duplicated: boolean;
  blockedByActiveTask?: boolean;
  task: {
    id: string;
    taskCode: string;
    status: PolicyReviewTaskStatus;
    overallRisk?: PolicyReviewRiskLevel | null;
    policyName: string;
    issuingAuthority: string;
    policyType: string;
    errorCode?: string | null;
  };
  answer?: PolicyReviewPayload;
  sources?: PolicyReviewSource[];
  meta?: PolicyReviewMeta;
  duplicateMessage?: string;
};

export type PolicyReviewErrorCode =
  | "REVIEW_UNAUTHENTICATED"
  | "REVIEW_AUTH_SESSION_ERROR"
  | "REVIEW_POLICY_NAME_INVALID"
  | "REVIEW_AUTHORITY_INVALID"
  | "REVIEW_TYPE_INVALID"
  | "REVIEW_INPUT_EMPTY"
  | "REVIEW_INPUT_TOO_SHORT"
  | "REVIEW_INPUT_TOO_LONG"
  | "REVIEW_INPUT_INVALID_CONTROL_CHARACTER"
  | "REVIEW_INPUT_BINARY_CONTENT"
  | "REVIEW_INPUT_INSUFFICIENT_CONTENT"
  | "REVIEW_EMBEDDING_TIMEOUT"
  | "REVIEW_EMBEDDING_UNAVAILABLE"
  | "REVIEW_EMBEDDING_INVALID_RESPONSE"
  | "REVIEW_MODEL_TIMEOUT"
  | "REVIEW_MODEL_UNAVAILABLE"
  | "REVIEW_MODEL_RATE_LIMITED"
  | "REVIEW_MODEL_INVALID_RESPONSE"
  | "REVIEW_TEXT_EMPTY"
  | "REVIEW_TEXT_TOO_SHORT"
  | "REVIEW_TEXT_TOO_LONG"
  | "REVIEW_REQUEST_KEY_INVALID"
  | "REVIEW_TASK_CREATE_FAILED"
  | "REVIEW_RETRIEVAL_FAILED"
  | "REVIEW_RETRIEVAL_DATA_UNAVAILABLE"
  | "REVIEW_NO_RELEVANT_SOURCES"
  | "REVIEW_MODEL_FAILED"
  | "REVIEW_INVALID_MODEL_OUTPUT"
  | "REVIEW_CITATION_VALIDATION_FAILED"
  | "REVIEW_EXCERPT_VALIDATION_FAILED"
  | "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED"
  | "REVIEW_CONSISTENCY_VALIDATION_FAILED"
  | "REVIEW_GENERATION_META_INVALID"
  | "REVIEW_SAVE_FAILED"
  | "REVIEW_TASK_STALE"
  | "REVIEW_TASK_ALREADY_RUNNING"
  | "REVIEW_TASK_SUPERSEDED"
  | "REVIEW_PERMISSION_DENIED"
  | "REVIEW_UNKNOWN_ERROR";

export type PolicyReviewAnalyzeError = {
  ok: false;
  code: PolicyReviewErrorCode;
  message: string;
  task?: {
    id: string;
    taskCode: string;
    status: "failed" | "processing";
  };
  sources?: PolicyReviewSource[];
};

export type PolicyReviewAnalyzeResponse =
  | PolicyReviewAnalyzeSuccess
  | PolicyReviewAnalyzeError;

export {
  MAX_POLICY_INPUT_LENGTH as MAX_POLICY_TEXT_LENGTH,
  MIN_POLICY_INPUT_LENGTH as MIN_POLICY_TEXT_LENGTH,
} from "@/lib/review/validate-policy-input";
export const MIN_POLICY_NAME_LENGTH = 2;
export const MAX_POLICY_NAME_LENGTH = 200;
export const MIN_AUTHORITY_LENGTH = 2;
export const MAX_AUTHORITY_LENGTH = 200;

export const POLICY_REVIEW_DISCLAIMER =
  "本结果由知识库检索和模型生成，仅用于初步识别风险条款和事实缺口，不代替法定公平竞争审查程序、执法判断或正式法律意见。";

export const POLICY_REVIEW_RISK_LABELS: Record<PolicyReviewRiskLevel, string> = {
  low: "低风险",
  medium: "中等风险",
  high: "较高风险",
  insufficient_evidence: "证据不足",
};

export const POLICY_REVIEW_ITEM_RISK_LABELS: Record<
  PolicyReviewItemRiskLevel,
  string
> = {
  low: "低风险",
  medium: "中等风险",
  high: "较高风险",
};

export const POLICY_REVIEW_RISK_TYPE_LABELS: Record<
  PolicyReviewRiskType,
  string
> = {
  market_access_exit: "市场准入和退出",
  free_flow: "商品和要素自由流动",
  operating_cost: "生产经营成本",
  operating_behavior: "生产经营行为",
  exception_review: "例外规定",
  procedure: "审查程序",
  other: "其他",
};
