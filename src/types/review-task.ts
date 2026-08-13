export type ReviewTaskStatus =
  | "draft"
  | "processing"
  | "completed"
  | "needs_information"
  | "failed";

export type ReviewOverallRisk =
  | "low"
  | "medium"
  | "high"
  | "uncertain"
  | "analyzing"
  | "not_generated";

export type ReviewPolicyType =
  | "financial_reward"
  | "government_procurement"
  | "investment_promotion"
  | "industry_management"
  | "market_access"
  | "other";

export const REVIEW_POLICY_TYPE_OPTIONS = [
  { value: "financial_reward", label: "财政奖励" },
  { value: "government_procurement", label: "政府采购" },
  { value: "investment_promotion", label: "招商引资" },
  { value: "industry_management", label: "行业管理" },
  { value: "market_access", label: "市场准入" },
  { value: "other", label: "其他" },
] as const satisfies ReadonlyArray<{
  value: ReviewPolicyType;
  label: string;
}>;

export type CreateReviewTaskInput = {
  policyName: string;
  issuingAuthority: string | null;
  policyType: ReviewPolicyType;
};

export type CreateReviewTaskSuccess = {
  ok: true;
  id: string;
  taskCode: string;
  status: ReviewTaskStatus;
  createdAt: string;
};

export type CreateReviewTaskErrorCode =
  | "UNAUTHENTICATED"
  | "VALIDATION_NAME_EMPTY"
  | "VALIDATION_NAME_SHORT"
  | "VALIDATION_NAME_LONG"
  | "VALIDATION_AUTHORITY_LONG"
  | "VALIDATION_POLICY_TYPE"
  | "PERMISSION_DENIED"
  | "DATABASE_UNAVAILABLE"
  | "UNKNOWN";

export type CreateReviewTaskError = {
  ok: false;
  code: CreateReviewTaskErrorCode;
  message: string;
};

export type CreateReviewTaskResult =
  | CreateReviewTaskSuccess
  | CreateReviewTaskError;

export type ReviewTaskCreatedView = {
  taskCode: string;
  status: ReviewTaskStatus;
  createdAt: string;
};
