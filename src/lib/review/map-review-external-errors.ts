import type { DeepSeekServiceError } from "@/lib/deepseek/errors";
import type { EmbeddingServiceError } from "@/lib/embedding/errors";
import {
  REVIEW_GENERATION_META_INVALID_CODE,
  REVIEW_GENERATION_META_INVALID_MESSAGE,
} from "@/lib/review/validate-review-generation-meta";
import type { PolicyReviewErrorCode } from "@/types/policy-review";
import {
  REVIEW_TASK_ALREADY_RUNNING_MESSAGE,
  REVIEW_TASK_SUPERSEDED_MESSAGE,
} from "@/lib/review/review-concurrency-guard";

export const REVIEW_EMBEDDING_TIMEOUT_MESSAGE =
  "政策文本向量化超时，请稍后重新审查。";

export const REVIEW_EMBEDDING_UNAVAILABLE_MESSAGE =
  "政策文本向量化服务暂不可用，请稍后重新审查。";

export const REVIEW_EMBEDDING_INVALID_RESPONSE_MESSAGE =
  "政策文本向量化返回异常，请稍后重新审查。";

export const REVIEW_MODEL_TIMEOUT_MESSAGE =
  "审查模型响应超时，请稍后重新审查。";

export const REVIEW_MODEL_UNAVAILABLE_MESSAGE =
  "审查模型服务暂不可用，请稍后重新审查。";

export const REVIEW_MODEL_RATE_LIMITED_MESSAGE =
  "审查服务当前请求较多，请稍后重新审查。";

export const REVIEW_MODEL_INVALID_RESPONSE_MESSAGE =
  "审查模型返回内容无法解析，请稍后重新审查。";

export const REVIEW_TASK_STALE_MESSAGE =
  "审查任务因运行中断或长时间无响应而终止，请重新发起审查。";

export {
  REVIEW_TASK_ALREADY_RUNNING_MESSAGE,
  REVIEW_TASK_SUPERSEDED_MESSAGE,
} from "@/lib/review/review-concurrency-guard";

export type ReviewExternalFailure = {
  code: PolicyReviewErrorCode;
  message: string;
  status: number;
};

export function mapEmbeddingErrorToReviewFailure(
  error: EmbeddingServiceError,
): ReviewExternalFailure {
  switch (error.code) {
    case "EMBEDDING_TIMEOUT":
      return {
        code: "REVIEW_EMBEDDING_TIMEOUT",
        message: REVIEW_EMBEDDING_TIMEOUT_MESSAGE,
        status: 503,
      };
    case "EMBEDDING_INVALID_RESPONSE":
    case "EMBEDDING_DIMENSION_MISMATCH":
      return {
        code: "REVIEW_EMBEDDING_INVALID_RESPONSE",
        message: REVIEW_EMBEDDING_INVALID_RESPONSE_MESSAGE,
        status: 502,
      };
    default:
      return {
        code: "REVIEW_EMBEDDING_UNAVAILABLE",
        message: REVIEW_EMBEDDING_UNAVAILABLE_MESSAGE,
        status: error.status >= 400 && error.status < 600 ? error.status : 503,
      };
  }
}

export function mapDeepSeekErrorToReviewFailure(
  error: DeepSeekServiceError,
): ReviewExternalFailure {
  switch (error.code) {
    case "DEEPSEEK_TIMEOUT":
      return {
        code: "REVIEW_MODEL_TIMEOUT",
        message: REVIEW_MODEL_TIMEOUT_MESSAGE,
        status: 503,
      };
    case "DEEPSEEK_RATE_LIMITED":
      return {
        code: "REVIEW_MODEL_RATE_LIMITED",
        message: REVIEW_MODEL_RATE_LIMITED_MESSAGE,
        status: 429,
      };
    case "DEEPSEEK_INVALID_RESPONSE":
      return {
        code: "REVIEW_MODEL_INVALID_RESPONSE",
        message: REVIEW_MODEL_INVALID_RESPONSE_MESSAGE,
        status: 502,
      };
    default:
      return {
        code: "REVIEW_MODEL_UNAVAILABLE",
        message: REVIEW_MODEL_UNAVAILABLE_MESSAGE,
        status: error.status >= 400 && error.status < 600 ? error.status : 503,
      };
  }
}

export function isReviewExternalErrorCode(
  code: string,
): code is Extract<
  PolicyReviewErrorCode,
  | "REVIEW_EMBEDDING_TIMEOUT"
  | "REVIEW_EMBEDDING_UNAVAILABLE"
  | "REVIEW_EMBEDDING_INVALID_RESPONSE"
  | "REVIEW_MODEL_TIMEOUT"
  | "REVIEW_MODEL_UNAVAILABLE"
  | "REVIEW_MODEL_RATE_LIMITED"
  | "REVIEW_MODEL_INVALID_RESPONSE"
> {
  return (
    code === "REVIEW_EMBEDDING_TIMEOUT" ||
    code === "REVIEW_EMBEDDING_UNAVAILABLE" ||
    code === "REVIEW_EMBEDDING_INVALID_RESPONSE" ||
    code === "REVIEW_MODEL_TIMEOUT" ||
    code === "REVIEW_MODEL_UNAVAILABLE" ||
    code === "REVIEW_MODEL_RATE_LIMITED" ||
    code === "REVIEW_MODEL_INVALID_RESPONSE"
  );
}

export function getReviewErrorDisplayMessage(input: {
  code: string;
  fallbackMessage: string;
}): string {
  switch (input.code) {
    case "REVIEW_EMBEDDING_TIMEOUT":
      return REVIEW_EMBEDDING_TIMEOUT_MESSAGE;
    case "REVIEW_EMBEDDING_UNAVAILABLE":
      return REVIEW_EMBEDDING_UNAVAILABLE_MESSAGE;
    case "REVIEW_EMBEDDING_INVALID_RESPONSE":
      return REVIEW_EMBEDDING_INVALID_RESPONSE_MESSAGE;
    case "REVIEW_MODEL_TIMEOUT":
      return REVIEW_MODEL_TIMEOUT_MESSAGE;
    case "REVIEW_MODEL_UNAVAILABLE":
      return REVIEW_MODEL_UNAVAILABLE_MESSAGE;
    case "REVIEW_MODEL_RATE_LIMITED":
      return REVIEW_MODEL_RATE_LIMITED_MESSAGE;
    case "REVIEW_MODEL_INVALID_RESPONSE":
      return REVIEW_MODEL_INVALID_RESPONSE_MESSAGE;
    case "REVIEW_TASK_STALE":
      return REVIEW_TASK_STALE_MESSAGE;
    case "REVIEW_TASK_ALREADY_RUNNING":
      return REVIEW_TASK_ALREADY_RUNNING_MESSAGE;
    case "REVIEW_TASK_SUPERSEDED":
      return REVIEW_TASK_SUPERSEDED_MESSAGE;
    case REVIEW_GENERATION_META_INVALID_CODE:
      return REVIEW_GENERATION_META_INVALID_MESSAGE;
    default:
      return input.fallbackMessage;
  }
}

export function shouldOfferReviewRetry(code: string): boolean {
  return (
    isReviewExternalErrorCode(code) ||
    code === "REVIEW_RETRIEVAL_FAILED" ||
    code === "REVIEW_RETRIEVAL_DATA_UNAVAILABLE" ||
    code === "REVIEW_UNKNOWN_ERROR" ||
    code === "REVIEW_MODEL_FAILED" ||
    code === "REVIEW_CONSISTENCY_VALIDATION_FAILED" ||
    code === REVIEW_GENERATION_META_INVALID_CODE ||
    code === "REVIEW_SAVE_FAILED" ||
    code === "REVIEW_TASK_STALE" ||
    code === "REVIEW_TASK_SUPERSEDED" ||
    code.startsWith("REVIEW_INPUT_")
  );
}
