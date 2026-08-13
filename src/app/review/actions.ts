"use server";

import { createClient } from "@/lib/supabase/server";
import { MissingSupabaseEnvError } from "@/lib/supabase/env";
import type {
  CreateReviewTaskErrorCode,
  CreateReviewTaskInput,
  CreateReviewTaskResult,
  ReviewPolicyType,
  ReviewTaskStatus,
} from "@/types/review-task";
import { REVIEW_POLICY_TYPE_OPTIONS } from "@/types/review-task";

const ALLOWED_POLICY_TYPES = new Set<ReviewPolicyType>(
  REVIEW_POLICY_TYPE_OPTIONS.map((option) => option.value),
);

function isReviewPolicyType(value: string): value is ReviewPolicyType {
  return ALLOWED_POLICY_TYPES.has(value as ReviewPolicyType);
}

function isReviewTaskStatus(value: string): value is ReviewTaskStatus {
  return (
    value === "draft" ||
    value === "processing" ||
    value === "completed" ||
    value === "needs_information" ||
    value === "failed"
  );
}

function logSafeError(
  code: CreateReviewTaskErrorCode,
  statusHint?: string | number,
): void {
  console.error("[createReviewTask]", {
    operation: "create_review_task",
    code,
    status: statusHint ?? null,
  });
}

function fail(
  code: CreateReviewTaskErrorCode,
  message: string,
  statusHint?: string | number,
): CreateReviewTaskResult {
  logSafeError(code, statusHint);
  return { ok: false, code, message };
}

export async function createReviewTask(
  input: CreateReviewTaskInput,
): Promise<CreateReviewTaskResult> {
  const policyName = input.policyName.trim();
  const issuingAuthorityRaw = input.issuingAuthority?.trim() ?? "";
  const issuingAuthority =
    issuingAuthorityRaw.length > 0 ? issuingAuthorityRaw : null;
  const policyType = input.policyType;

  if (policyName.length === 0) {
    return fail("VALIDATION_NAME_EMPTY", "请填写政策名称");
  }

  if (policyName.length < 2) {
    return fail("VALIDATION_NAME_SHORT", "请填写政策名称");
  }

  if (policyName.length > 200) {
    return fail("VALIDATION_NAME_LONG", "政策名称不得超过200个字符");
  }

  if (issuingAuthority !== null && issuingAuthority.length > 200) {
    return fail("VALIDATION_AUTHORITY_LONG", "制定主体不得超过200个字符");
  }

  if (!isReviewPolicyType(policyType)) {
    return fail("VALIDATION_POLICY_TYPE", "创建任务失败，请稍后重试");
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return fail(
        "UNAUTHENTICATED",
        "登录状态已失效，请重新登录",
        userError?.status,
      );
    }

    const { data, error } = await supabase
      .from("review_tasks")
      .insert({
        user_id: user.id,
        policy_name: policyName,
        issuing_authority: issuingAuthority,
        policy_type: policyType,
        status: "draft",
        overall_risk: "not_generated",
        risk_clause_count: 0,
        missing_fact_count: 0,
        citation_count: 0,
      })
      .select("id, task_code, status, created_at")
      .single();

    if (error) {
      const normalized = error.message.toLowerCase();
      const statusCode = error.code;

      if (
        statusCode === "42501" ||
        normalized.includes("row-level security") ||
        normalized.includes("permission") ||
        normalized.includes("policy")
      ) {
        return fail(
          "PERMISSION_DENIED",
          "当前账号无权创建审查任务",
          statusCode,
        );
      }

      return fail(
        "DATABASE_UNAVAILABLE",
        "暂时无法创建审查任务，请稍后重试",
        statusCode,
      );
    }

    if (!data || !isReviewTaskStatus(data.status)) {
      return fail("UNKNOWN", "创建任务失败，请稍后重试");
    }

    return {
      ok: true,
      id: data.id,
      taskCode: data.task_code,
      status: data.status,
      createdAt: data.created_at,
    };
  } catch (error: unknown) {
    if (error instanceof MissingSupabaseEnvError) {
      return fail("DATABASE_UNAVAILABLE", "暂时无法创建审查任务，请稍后重试");
    }

    return fail("UNKNOWN", "创建任务失败，请稍后重试");
  }
}
