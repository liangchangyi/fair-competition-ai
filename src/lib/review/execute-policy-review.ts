import "server-only";

import type { AuthenticatedUserContext } from "@/lib/auth/require-authenticated-user";
import { getDeepSeekConfig } from "@/lib/deepseek/config";
import { buildPolicyReviewQueries } from "@/lib/review/build-review-queries";
import {
  buildInsufficientEvidencePayload,
  generatePolicyReview,
  PolicyReviewGenerationError,
} from "@/lib/review/generate-policy-review";
import { sha256PolicyText } from "@/lib/review/policy-text-hash";
import { logReviewInputValidation } from "@/lib/review/review-input-validation-log";
import { validatePolicyInput } from "@/lib/review/validate-policy-input";
import {
  REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
  REVIEW_CONSISTENCY_VALIDATION_FAILED_MESSAGE,
  runReviewConsistencyGate,
} from "@/lib/review/review-consistency-gate";
import {
  applyReviewGenerationMeta,
} from "@/lib/review/build-review-generation-meta";
import {
  REVIEW_GENERATION_META_INVALID_CODE,
  REVIEW_GENERATION_META_INVALID_MESSAGE,
  logReviewGenerationMetaValidation,
  validateReviewGenerationMeta,
} from "@/lib/review/validate-review-generation-meta";
import { failReviewTaskSafe } from "@/lib/review/fail-review-task";
import { reconcileStaleReviewTasks } from "@/lib/review/reconcile-stale-review-tasks";
import { loadCompletedReviewTaskResult } from "@/lib/review/load-review-task-result";
import { logPolicyReviewStageFailure } from "@/lib/review/review-stage-log";
import { retrieveReviewSources } from "@/lib/review/retrieve-review-sources";
import {
  REVIEW_DUPLICATE_FAILED_MESSAGE,
  REVIEW_DUPLICATE_PROCESSING_MESSAGE,
  logReviewIdempotency,
  mapReviewTaskStatusForClient,
  normalizeReviewRequestKey,
} from "@/lib/review/review-idempotency";
import {
  REVIEW_TASK_ALREADY_RUNNING_MESSAGE,
  logReviewConcurrencyGuard,
  mapDbStatusToConcurrencyActiveStatus,
} from "@/lib/review/review-concurrency-guard";
import type { ReviewPolicyType } from "@/types/review-task";
import { REVIEW_POLICY_TYPE_OPTIONS } from "@/types/review-task";
import type {
  PolicyReviewAnalyzeSuccess,
  PolicyReviewErrorCode,
  PolicyReviewPayload,
  PolicyReviewSource,
  PolicyReviewTaskStatus,
} from "@/types/policy-review";
import {
  MAX_AUTHORITY_LENGTH,
  MAX_POLICY_NAME_LENGTH,
  MIN_AUTHORITY_LENGTH,
  MIN_POLICY_NAME_LENGTH,
  POLICY_REVIEW_DISCLAIMER,
} from "@/types/policy-review";

export class PolicyReviewServiceError extends Error {
  readonly code: PolicyReviewErrorCode;
  readonly status: number;
  readonly task?: { id: string; taskCode: string; status: "failed" | "processing" };
  readonly sources?: PolicyReviewSource[];

  constructor(
    code: PolicyReviewErrorCode,
    message: string,
    status: number,
    options?: {
      task?: { id: string; taskCode: string; status: "failed" | "processing" };
      sources?: PolicyReviewSource[];
    },
  ) {
    super(message);
    this.name = "PolicyReviewServiceError";
    this.code = code;
    this.status = status;
    this.task = options?.task;
    this.sources = options?.sources;
  }
}

const ALLOWED_POLICY_TYPES = new Set(
  REVIEW_POLICY_TYPE_OPTIONS.map((option) => option.value),
);

function validateMetadata(input: {
  policyName: string;
  issuingAuthority: string;
  policyType: string;
}): {
  policyName: string;
  issuingAuthority: string;
  policyType: ReviewPolicyType;
} {
  const policyName = input.policyName.trim();
  const issuingAuthority = input.issuingAuthority.trim();
  const policyType = input.policyType.trim();

  if (
    policyName.length < MIN_POLICY_NAME_LENGTH ||
    policyName.length > MAX_POLICY_NAME_LENGTH
  ) {
    throw new PolicyReviewServiceError(
      "REVIEW_POLICY_NAME_INVALID",
      "请填写有效的政策名称（2—200个字符）",
      400,
    );
  }

  if (
    issuingAuthority.length < MIN_AUTHORITY_LENGTH ||
    issuingAuthority.length > MAX_AUTHORITY_LENGTH
  ) {
    throw new PolicyReviewServiceError(
      "REVIEW_AUTHORITY_INVALID",
      "请填写有效的发文机关（2—200个字符）",
      400,
    );
  }

  if (!ALLOWED_POLICY_TYPES.has(policyType as ReviewPolicyType)) {
    throw new PolicyReviewServiceError(
      "REVIEW_TYPE_INVALID",
      "政策类型无效",
      400,
    );
  }

  return {
    policyName,
    issuingAuthority,
    policyType: policyType as ReviewPolicyType,
  };
}

function validateReviewPolicyInput(rawPolicyText: string): {
  policyText: string;
  hash: string;
  charCount: number;
} {
  const validation = validatePolicyInput(rawPolicyText);
  logReviewInputValidation(validation);

  if (!validation.valid) {
    throw new PolicyReviewServiceError(
      validation.code,
      validation.message,
      400,
    );
  }

  const { hash, charCount } = sha256PolicyText(validation.text);

  return {
    policyText: validation.text,
    hash,
    charCount,
  };
}

async function abortReviewTask(
  supabase: AuthenticatedUserContext["supabase"],
  input: {
    taskId: string;
    taskRef: { id: string; taskCode: string; status: "processing" };
    code: PolicyReviewErrorCode;
    message: string;
    status: number;
    stage: "embedding" | "retrieval" | "model" | "validation" | "save";
    durationMs?: number;
    sources?: PolicyReviewSource[];
  },
): Promise<never> {
  await failReviewTaskSafe(supabase, input.taskId, input.code);
  logPolicyReviewStageFailure({
    stage: input.stage,
    errorCode: input.code,
    durationMs: input.durationMs,
  });
  throw new PolicyReviewServiceError(input.code, input.message, input.status, {
    task: { ...input.taskRef, status: "failed" },
    ...(input.sources ? { sources: input.sources } : {}),
  });
}

async function completeTask(
  supabase: AuthenticatedUserContext["supabase"],
  input: {
    taskId: string;
    answer: PolicyReviewPayload;
    sources: PolicyReviewSource[];
    retrievedCount: number;
    usedSourceCount: number;
    model: string | null;
    hash: string;
    charCount: number;
  },
): Promise<void> {
  const { error } = await supabase.rpc("complete_review_task", {
    p_task_id: input.taskId,
    p_result_json: input.answer,
    p_citations_json: input.sources,
    p_summary: input.answer.summary,
    p_risk_level: input.answer.overallRisk,
    p_issue_count: input.answer.riskItems.length,
    p_citation_count: input.answer.citedSourceIds.length,
    p_missing_fact_count: input.answer.factualGaps.length,
    p_retrieval_count: input.retrievedCount,
    p_used_source_count: input.usedSourceCount,
    p_model: input.model,
    p_policy_text_hash: input.hash,
    p_policy_text_char_count: input.charCount,
  });

  if (error) {
    throw new PolicyReviewServiceError(
      "REVIEW_SAVE_FAILED",
      "审查结果保存失败，请稍后重试",
      502,
    );
  }
}

type IdempotentCreateRpcResult = {
  task_id: string;
  task_code: string;
  status: string;
  created: boolean;
  blocked_by_active_task: boolean;
  concurrency_guard: "existing-active" | "unique-conflict" | null;
};

async function createReviewTaskIdempotent(
  supabase: AuthenticatedUserContext["supabase"],
  input: {
    requestKey: string;
    policyName: string;
    issuingAuthority: string;
    policyType: ReviewPolicyType;
    hash: string;
    charCount: number;
  },
): Promise<IdempotentCreateRpcResult> {
  const { data, error } = await supabase.rpc("create_review_task_idempotent", {
    p_request_key: input.requestKey,
    p_policy_name: input.policyName,
    p_issuing_authority: input.issuingAuthority,
    p_policy_type: input.policyType,
    p_policy_text_hash: input.hash,
    p_policy_text_char_count: input.charCount,
  });

  if (error || !data || typeof data !== "object" || data === null) {
    throw new PolicyReviewServiceError(
      "REVIEW_TASK_CREATE_FAILED",
      "暂时无法创建审查任务，请稍后重试",
      502,
    );
  }

  const record = data as Record<string, unknown>;
  const taskId = typeof record.task_id === "string" ? record.task_id : null;
  const taskCode = typeof record.task_code === "string" ? record.task_code : null;
  const status = typeof record.status === "string" ? record.status : null;

  if (!taskId || !taskCode || !status) {
    throw new PolicyReviewServiceError(
      "REVIEW_TASK_CREATE_FAILED",
      "暂时无法创建审查任务，请稍后重试",
      502,
    );
  }

  return {
    task_id: taskId,
    task_code: taskCode,
    status,
    created: record.created === true,
    blocked_by_active_task: record.blocked_by_active_task === true,
    concurrency_guard:
      record.concurrency_guard === "existing-active" ||
      record.concurrency_guard === "unique-conflict"
        ? record.concurrency_guard
        : null,
  };
}

function buildTaskRef(input: {
  id: string;
  taskCode: string;
  status: PolicyReviewTaskStatus;
  policyName: string;
  issuingAuthority: string;
  policyType: string;
  overallRisk?: PolicyReviewAnalyzeSuccess["task"]["overallRisk"];
  errorCode?: string | null;
}): PolicyReviewAnalyzeSuccess["task"] {
  return {
    id: input.id,
    taskCode: input.taskCode,
    status: input.status,
    policyName: input.policyName,
    issuingAuthority: input.issuingAuthority,
    policyType: input.policyType,
    ...(input.overallRisk !== undefined ? { overallRisk: input.overallRisk } : {}),
    ...(input.errorCode !== undefined ? { errorCode: input.errorCode } : {}),
  };
}

async function resolveBlockedByActiveTask(
  supabase: AuthenticatedUserContext["supabase"],
  taskId: string,
  validated: {
    policyName: string;
    issuingAuthority: string;
    policyType: ReviewPolicyType;
  },
  guardStatus: "existing-active" | "unique-conflict",
): Promise<PolicyReviewAnalyzeSuccess> {
  const { data: task, error } = await supabase
    .from("review_tasks")
    .select(
      "id, task_code, status, policy_name, issuing_authority, policy_type, overall_risk, error_message",
    )
    .eq("id", taskId)
    .single();

  if (error || !task) {
    throw new PolicyReviewServiceError(
      "REVIEW_TASK_CREATE_FAILED",
      "暂时无法创建审查任务，请稍后重试",
      502,
    );
  }

  const clientStatus = mapReviewTaskStatusForClient(task.status);
  const activeStatus = mapDbStatusToConcurrencyActiveStatus(task.status);
  logReviewConcurrencyGuard({
    status: guardStatus,
    ...(activeStatus ? { activeStatus } : {}),
  });

  return {
    ok: true,
    duplicated: false,
    blockedByActiveTask: true,
    task: buildTaskRef({
      id: task.id,
      taskCode: task.task_code,
      status: clientStatus,
      policyName: task.policy_name,
      issuingAuthority: task.issuing_authority ?? validated.issuingAuthority,
      policyType: task.policy_type ?? validated.policyType,
      overallRisk:
        task.overall_risk as PolicyReviewAnalyzeSuccess["task"]["overallRisk"],
      errorCode: task.error_message,
    }),
    duplicateMessage: REVIEW_TASK_ALREADY_RUNNING_MESSAGE,
  };
}

async function resolveDuplicateReviewSubmission(
  supabase: AuthenticatedUserContext["supabase"],
  taskId: string,
  validated: {
    policyName: string;
    issuingAuthority: string;
    policyType: ReviewPolicyType;
  },
): Promise<PolicyReviewAnalyzeSuccess> {
  const { data: task, error } = await supabase
    .from("review_tasks")
    .select(
      "id, task_code, status, error_message, policy_name, issuing_authority, policy_type, overall_risk, policy_text_hash, policy_text_char_count, retrieval_count, used_source_count, risk_clause_count, citation_count, completed_at",
    )
    .eq("id", taskId)
    .single();

  if (error || !task) {
    throw new PolicyReviewServiceError(
      "REVIEW_TASK_CREATE_FAILED",
      "暂时无法创建审查任务，请稍后重试",
      502,
    );
  }

  const clientStatus = mapReviewTaskStatusForClient(task.status);
  logReviewIdempotency({ status: "duplicate", taskStatus: clientStatus });

  const taskRef = buildTaskRef({
    id: task.id,
    taskCode: task.task_code,
    status: clientStatus,
    policyName: task.policy_name,
    issuingAuthority: task.issuing_authority ?? validated.issuingAuthority,
    policyType: task.policy_type ?? validated.policyType,
    overallRisk:
      task.overall_risk as PolicyReviewAnalyzeSuccess["task"]["overallRisk"],
    errorCode: task.error_message,
  });

  if (task.status === "processing" || task.status === "draft") {
    return {
      ok: true,
      duplicated: true,
      task: taskRef,
      duplicateMessage: REVIEW_DUPLICATE_PROCESSING_MESSAGE,
    };
  }

  if (task.status === "failed") {
    return {
      ok: true,
      duplicated: true,
      task: taskRef,
      duplicateMessage: REVIEW_DUPLICATE_FAILED_MESSAGE,
    };
  }

  if (task.status === "completed") {
    const loaded = await loadCompletedReviewTaskResult(supabase, task);
    if (!loaded) {
      throw new PolicyReviewServiceError(
        "REVIEW_SAVE_FAILED",
        "审查结果读取失败，请稍后重试",
        502,
      );
    }

    return {
      ok: true,
      duplicated: true,
      task: {
        ...taskRef,
        status: "completed",
        overallRisk: loaded.answer.overallRisk,
      },
      answer: loaded.answer,
      sources: loaded.sources,
      meta: loaded.meta,
    };
  }

  throw new PolicyReviewServiceError(
    "REVIEW_TASK_CREATE_FAILED",
    "暂时无法创建审查任务，请稍后重试",
    502,
  );
}

export async function executePolicyReview(input: {
  /** 由 Route Handler 完成认证后传入；服务内不得再次 createClient / getUser */
  auth: AuthenticatedUserContext;
  policyName: string;
  issuingAuthority: string;
  policyType: string;
  policyText: string;
  requestKey: string;
}): Promise<PolicyReviewAnalyzeSuccess> {
  if (!input.auth?.user?.id || !input.auth.supabase) {
    throw new PolicyReviewServiceError(
      "REVIEW_UNAUTHENTICATED",
      "当前没有有效登录会话，请重新登录。",
      401,
    );
  }

  const policyFields = validateReviewPolicyInput(input.policyText);
  const metadata = validateMetadata(input);
  const validated = {
    ...metadata,
    ...policyFields,
  };
  const { supabase } = input.auth;

  const requestKey = normalizeReviewRequestKey(input.requestKey);
  if (!requestKey) {
    throw new PolicyReviewServiceError(
      "REVIEW_REQUEST_KEY_INVALID",
      "审查请求标识无效，请刷新页面后重试",
      400,
    );
  }

  await reconcileStaleReviewTasks(supabase);

  const created = await createReviewTaskIdempotent(supabase, {
    requestKey,
    policyName: validated.policyName,
    issuingAuthority: validated.issuingAuthority,
    policyType: validated.policyType,
    hash: validated.hash,
    charCount: validated.charCount,
  });

  if (created.blocked_by_active_task) {
    return resolveBlockedByActiveTask(
      supabase,
      created.task_id,
      validated,
      created.concurrency_guard ?? "existing-active",
    );
  }

  if (!created.created) {
    return resolveDuplicateReviewSubmission(supabase, created.task_id, validated);
  }

  logReviewConcurrencyGuard({ status: "created" });

  const task = {
    id: created.task_id,
    task_code: created.task_code,
    status: created.status,
  };

  const taskRef = {
    id: task.id,
    taskCode: task.task_code,
    status: "processing" as const,
  };

  const reviewStartedAt = Date.now();

  try {
    const queries = buildPolicyReviewQueries({
      policyName: validated.policyName,
      issuingAuthority: validated.issuingAuthority,
      policyType: validated.policyType,
      policyText: validated.policyText,
    });

    const retrieval = await retrieveReviewSources(queries);

    if (retrieval.kind === "failed") {
      await abortReviewTask(supabase, {
        taskId: task.id,
        taskRef,
        code: retrieval.failure.code,
        message: retrieval.failure.message,
        status: retrieval.failure.status,
        stage: retrieval.failure.code.startsWith("REVIEW_EMBEDDING_")
          ? "embedding"
          : "retrieval",
        durationMs: Date.now() - reviewStartedAt,
      });
    }

    let answer!: PolicyReviewPayload;
    let sources: PolicyReviewSource[] = [];
    let usedSourceCount = 0;
    let retrievedCount = 0;
    let generationModel: string | null = null;

    if (retrieval.kind === "no_results") {
      answer = buildInsufficientEvidencePayload();
      retrievedCount = 0;
      usedSourceCount = 0;
    } else if (retrieval.kind === "success") {
      sources = retrieval.sources;
      retrievedCount = retrieval.retrievedCount;

      try {
        getDeepSeekConfig();
      } catch {
        await abortReviewTask(supabase, {
          taskId: task.id,
          taskRef,
          code: "REVIEW_MODEL_UNAVAILABLE",
          message: "模型服务未正确配置，暂无法生成审查结果",
          status: 500,
          stage: "model",
          durationMs: Date.now() - reviewStartedAt,
          sources,
        });
      }

      try {
        const generated = await generatePolicyReview({
          policyName: validated.policyName,
          issuingAuthority: validated.issuingAuthority,
          policyType: validated.policyType,
          policyText: validated.policyText,
          sources,
        });
        answer = generated.answer;
        sources = generated.usedSources;
        usedSourceCount = generated.usedSources.length;
        generationModel = generated.generationModel;
      } catch (error: unknown) {
        if (error instanceof PolicyReviewGenerationError) {
          await abortReviewTask(supabase, {
            taskId: task.id,
            taskRef,
            code: error.code,
            message: error.message,
            status: 502,
            stage: "model",
            durationMs: Date.now() - reviewStartedAt,
            sources,
          });
        }
        await abortReviewTask(supabase, {
          taskId: task.id,
          taskRef,
          code: "REVIEW_MODEL_UNAVAILABLE",
          message: "模型生成失败，请稍后重试",
          status: 502,
          stage: "model",
          durationMs: Date.now() - reviewStartedAt,
          sources,
        });
      }
    }

    if (!answer.disclaimer.trim()) {
      answer = { ...answer, disclaimer: POLICY_REVIEW_DISCLAIMER };
    }

    const insufficientEvidence = retrieval.kind === "no_results";

    answer = applyReviewGenerationMeta(answer, {
      sourceCount: usedSourceCount,
      generatedAt: new Date().toISOString(),
    });

    const generationMetaValidation = validateReviewGenerationMeta(answer);
    logReviewGenerationMetaValidation(
      generationMetaValidation,
      answer.reviewGenerationMeta,
    );

    if (!generationMetaValidation.valid) {
      await abortReviewTask(supabase, {
        taskId: task.id,
        taskRef,
        code: REVIEW_GENERATION_META_INVALID_CODE,
        message: REVIEW_GENERATION_META_INVALID_MESSAGE,
        status: 422,
        stage: "validation",
        durationMs: Date.now() - reviewStartedAt,
        sources,
      });
    }

    const consistency = runReviewConsistencyGate({
      answer,
      policyText: validated.policyText,
      sources,
      insufficientEvidence,
    });

    if (!consistency.valid) {
      await abortReviewTask(supabase, {
        taskId: task.id,
        taskRef,
        code: REVIEW_CONSISTENCY_VALIDATION_FAILED_CODE,
        message: REVIEW_CONSISTENCY_VALIDATION_FAILED_MESSAGE,
        status: 422,
        stage: "validation",
        durationMs: Date.now() - reviewStartedAt,
        sources,
      });
    }

    try {
      await completeTask(supabase, {
        taskId: task.id,
        answer,
        sources,
        retrievedCount,
        usedSourceCount,
        model: generationModel,
        hash: validated.hash,
        charCount: validated.charCount,
      });
    } catch (error: unknown) {
      await failReviewTaskSafe(supabase, task.id, "REVIEW_SAVE_FAILED");
      logPolicyReviewStageFailure({
        stage: "save",
        errorCode: "REVIEW_SAVE_FAILED",
        durationMs: Date.now() - reviewStartedAt,
      });
      if (error instanceof PolicyReviewServiceError) {
        throw error;
      }
      throw new PolicyReviewServiceError(
        "REVIEW_SAVE_FAILED",
        "审查结果保存失败，请稍后重试",
        502,
        {
          task: { ...taskRef, status: "failed" },
          sources,
        },
      );
    }

    if (process.env.NODE_ENV === "development") {
      console.debug(
        [
          "operation=policy-review",
          "stage=save",
          "status=passed",
          `durationMs=${Date.now() - reviewStartedAt}`,
        ].join(" "),
      );
    }

    logReviewIdempotency({ status: "new", taskStatus: "completed" });

    return {
      ok: true,
      duplicated: false,
      task: buildTaskRef({
        id: task.id,
        taskCode: task.task_code,
        status: "completed",
        policyName: validated.policyName,
        issuingAuthority: validated.issuingAuthority,
        policyType: validated.policyType,
        overallRisk: answer.overallRisk,
      }),
      answer,
      sources,
      meta: {
        taskId: task.id,
        taskCode: task.task_code,
        retrievedCount,
        usedSourceCount,
        riskItemCount: answer.riskItems.length,
        citationCount: answer.citedSourceIds.length,
        generationProvider: "DeepSeek",
        generationModel,
        policyTextHash: validated.hash,
        policyTextCharCount: validated.charCount,
        generatedAt: new Date().toISOString(),
        ...(retrieval.kind === "success" && retrieval.partialDegraded
          ? { retrievalPartialDegraded: true }
          : {}),
      },
    };
  } catch (error: unknown) {
    if (error instanceof PolicyReviewServiceError) {
      throw error;
    }

    await failReviewTaskSafe(supabase, task.id, "REVIEW_UNKNOWN_ERROR");
    logPolicyReviewStageFailure({
      stage: "model",
      errorCode: "REVIEW_UNKNOWN_ERROR",
      durationMs: Date.now() - reviewStartedAt,
    });
    throw new PolicyReviewServiceError(
      "REVIEW_UNKNOWN_ERROR",
      "政策审查出现未知错误",
      500,
      { task: { ...taskRef, status: "failed" } },
    );
  }
}
