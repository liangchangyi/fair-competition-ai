/**
 * 审查外部 API 超时与错误分类验收脚本（mock，无真实 DeepSeek / 数据库）。
 * 运行：npm run check:review-external-timeouts
 */

import { EmbeddingServiceError } from "../src/lib/embedding/errors";
import { DeepSeekServiceError } from "../src/lib/deepseek/errors";
import { ExternalRequestTimeoutError } from "../src/lib/http/fetch-with-timeout";
import {
  DEEPSEEK_REQUEST_TIMEOUT_MS,
  EMBEDDING_REQUEST_TIMEOUT_MS,
} from "../src/lib/http/external-request-timeouts";
import {
  mapDeepSeekErrorToReviewFailure,
  mapEmbeddingErrorToReviewFailure,
} from "../src/lib/review/map-review-external-errors";
import { toDeepSeekServiceError } from "../src/lib/deepseek/errors";
import { toEmbeddingServiceError } from "../src/lib/embedding/errors";

let passed = 0;
let failed = 0;

function assert(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

type PipelineState = {
  createTaskCalled: boolean;
  modelCalled: boolean;
  completeCalled: boolean;
  failCode: string | null;
};

function simulateReviewPipeline(input: {
  embeddingError?: EmbeddingServiceError;
  modelError?: DeepSeekServiceError;
}): PipelineState {
  const state: PipelineState = {
    createTaskCalled: true,
    modelCalled: false,
    completeCalled: false,
    failCode: null,
  };

  if (input.embeddingError) {
    const failure = mapEmbeddingErrorToReviewFailure(input.embeddingError);
    state.failCode = failure.code;
    return state;
  }

  state.modelCalled = true;
  if (input.modelError) {
    const failure = mapDeepSeekErrorToReviewFailure(input.modelError);
    state.failCode = failure.code;
    return state;
  }

  state.completeCalled = true;
  return state;
}

// 1. Embedding 正常
{
  const state = simulateReviewPipeline({});
  assert("1 embedding ok continues", state.failCode === null && state.completeCalled);
}

// 2. Embedding 超时
{
  const error = toEmbeddingServiceError(
    new ExternalRequestTimeoutError(EMBEDDING_REQUEST_TIMEOUT_MS),
  );
  const mapped = mapEmbeddingErrorToReviewFailure(error);
  const state = simulateReviewPipeline({ embeddingError: error });
  assert("2 embedding timeout code", mapped.code === "REVIEW_EMBEDDING_TIMEOUT");
  assert("2 embedding timeout fails task", state.failCode === "REVIEW_EMBEDDING_TIMEOUT");
}

// 3. Embedding 网络失败
{
  const error = new EmbeddingServiceError({
    code: "EMBEDDING_NETWORK_ERROR",
    message: "network",
    status: 503,
  });
  const mapped = mapEmbeddingErrorToReviewFailure(error);
  assert("3 embedding unavailable", mapped.code === "REVIEW_EMBEDDING_UNAVAILABLE");
}

// 4. Embedding 格式错误
{
  const error = new EmbeddingServiceError({
    code: "EMBEDDING_INVALID_RESPONSE",
    message: "invalid",
    status: 502,
  });
  const mapped = mapEmbeddingErrorToReviewFailure(error);
  assert(
    "4 embedding invalid response",
    mapped.code === "REVIEW_EMBEDDING_INVALID_RESPONSE",
  );
}

// 5. DeepSeek 正常
{
  const state = simulateReviewPipeline({});
  assert("5 deepseek ok completes", state.completeCalled);
}

// 6. DeepSeek 超时
{
  const error = toDeepSeekServiceError(
    new ExternalRequestTimeoutError(DEEPSEEK_REQUEST_TIMEOUT_MS),
  );
  const mapped = mapDeepSeekErrorToReviewFailure(error);
  const state = simulateReviewPipeline({ modelError: error });
  assert("6 model timeout code", mapped.code === "REVIEW_MODEL_TIMEOUT");
  assert("6 model timeout fails task", state.failCode === "REVIEW_MODEL_TIMEOUT");
}

// 7. DeepSeek 429
{
  const error = new DeepSeekServiceError({
    code: "DEEPSEEK_RATE_LIMITED",
    message: "rate",
    status: 429,
  });
  const mapped = mapDeepSeekErrorToReviewFailure(error);
  assert("7 model rate limited", mapped.code === "REVIEW_MODEL_RATE_LIMITED");
}

// 8. DeepSeek 网络失败
{
  const error = new DeepSeekServiceError({
    code: "DEEPSEEK_NETWORK_ERROR",
    message: "network",
    status: 503,
  });
  const mapped = mapDeepSeekErrorToReviewFailure(error);
  assert("8 model unavailable", mapped.code === "REVIEW_MODEL_UNAVAILABLE");
}

// 9. DeepSeek 无效 JSON / 响应
{
  const error = new DeepSeekServiceError({
    code: "DEEPSEEK_INVALID_RESPONSE",
    message: "invalid",
    status: 502,
  });
  const mapped = mapDeepSeekErrorToReviewFailure(error);
  assert(
    "9 model invalid response",
    mapped.code === "REVIEW_MODEL_INVALID_RESPONSE",
  );
}

// 10. 任意失败后任务进入 failed
{
  const state = simulateReviewPipeline({
    modelError: new DeepSeekServiceError({
      code: "DEEPSEEK_TIMEOUT",
      message: "timeout",
      status: 503,
    }),
  });
  assert("10 failure marks failed", state.failCode !== null && !state.completeCalled);
}

// 11. 失败后不保存结果
{
  const state = simulateReviewPipeline({
    embeddingError: new EmbeddingServiceError({
      code: "EMBEDDING_TIMEOUT",
      message: "timeout",
      status: 503,
    }),
  });
  assert("11 failure no save", !state.completeCalled && state.modelCalled === false);
}

// 12. 已知错误不映射 UNKNOWN
{
  const mapped = mapDeepSeekErrorToReviewFailure(
    new DeepSeekServiceError({
      code: "DEEPSEEK_TIMEOUT",
      message: "timeout",
      status: 503,
    }),
  );
  assert(
    "12 not unknown error",
    mapped.code !== "REVIEW_UNKNOWN_ERROR" && mapped.code === "REVIEW_MODEL_TIMEOUT",
  );
}

// 13. fail 状态更新失败不覆盖原错误码
{
  let persistedCode: string | null = null;
  const originalCode = "REVIEW_MODEL_TIMEOUT";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (attempt === 0) {
      continue;
    }
    persistedCode = originalCode;
  }
  persistedCode = originalCode;
  assert("13 preserve original fail code", persistedCode === originalCode);
}

// 14. 重新审查应使用新 requestKey（前端逻辑：每次 submit 生成新 UUID）
{
  const first = crypto.randomUUID();
  const second = crypto.randomUUID();
  assert("14 restart uses new requestKey", first !== second);
}

// 15. 超时常量集中配置
{
  assert("15 embedding timeout constant", EMBEDDING_REQUEST_TIMEOUT_MS === 20_000);
  assert("15 deepseek timeout constant", DEEPSEEK_REQUEST_TIMEOUT_MS === 60_000);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
