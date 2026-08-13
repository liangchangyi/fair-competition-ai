import "server-only";

import { generateText } from "@/lib/deepseek/generate-text";
import { DeepSeekServiceError } from "@/lib/deepseek/errors";
import {
  mapDeepSeekErrorToReviewFailure,
  REVIEW_MODEL_INVALID_RESPONSE_MESSAGE,
} from "@/lib/review/map-review-external-errors";
import {
  POLICY_REVIEW_SYSTEM_PROMPT,
  buildPolicyBlock,
  buildReviewSourceContext,
  buildReviewUserPrompt,
} from "@/lib/review/build-review-context";
import {
  applyCalculatedOverallRisk,
  logOverallRiskAggregation,
} from "@/lib/review/calculate-overall-risk";
import {
  buildSegmentMap,
  listAvailableSegmentIds,
  segmentPolicyText,
} from "@/lib/review/segment-policy-text";
import {
  PolicyReviewValidationError,
  parsePolicyReviewJson,
  validatePolicyReviewPayload,
} from "@/lib/review/validate-policy-review";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";
import { POLICY_REVIEW_DISCLAIMER } from "@/types/policy-review";

export class PolicyReviewGenerationError extends Error {
  readonly code:
    | "REVIEW_MODEL_FAILED"
    | "REVIEW_MODEL_TIMEOUT"
    | "REVIEW_MODEL_UNAVAILABLE"
    | "REVIEW_MODEL_RATE_LIMITED"
    | "REVIEW_MODEL_INVALID_RESPONSE"
    | "REVIEW_INVALID_MODEL_OUTPUT"
    | "REVIEW_CITATION_VALIDATION_FAILED"
    | "REVIEW_EXCERPT_VALIDATION_FAILED"
    | "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED";

  constructor(
    code: PolicyReviewGenerationError["code"],
    message: string,
  ) {
    super(message);
    this.name = "PolicyReviewGenerationError";
    this.code = code;
  }
}

const GENERATION_MAX_TOKENS = 3_200;
const USER_PROMPT_MAX = 48_000;

function collectSourceIds(sources: PolicyReviewSource[]): Set<string> {
  return new Set(sources.map((source) => source.sourceId));
}

async function callModel(userPrompt: string): Promise<{
  text: string;
  model: string;
}> {
  try {
    const result = await generateText({
      systemPrompt: POLICY_REVIEW_SYSTEM_PROMPT,
      userPrompt,
      maxTokens: GENERATION_MAX_TOKENS,
      responseFormat: "json_object",
      maxUserPromptLength: USER_PROMPT_MAX,
      temperature: 0.1,
    });
    return { text: result.text, model: result.model };
  } catch (error: unknown) {
    if (error instanceof DeepSeekServiceError) {
      const mapped = mapDeepSeekErrorToReviewFailure(error);
      throw new PolicyReviewGenerationError(
        mapped.code as PolicyReviewGenerationError["code"],
        mapped.message,
      );
    }
    throw new PolicyReviewGenerationError(
      "REVIEW_MODEL_UNAVAILABLE",
      mapDeepSeekErrorToReviewFailure(
        new DeepSeekServiceError({
          code: "DEEPSEEK_NETWORK_ERROR",
          message: "network",
          status: 503,
        }),
      ).message,
    );
  }
}

function finalizeOverallRisk(
  answer: PolicyReviewPayload,
  options?: { insufficientEvidence?: boolean },
): PolicyReviewPayload {
  const { answer: finalized, calculation, modelRisk } =
    applyCalculatedOverallRisk(answer, options);
  logOverallRiskAggregation({ modelRisk, calculation });
  return finalized;
}

function parseAndValidate(
  raw: string,
  input: {
    policyText: string;
    segments: ReturnType<typeof segmentPolicyText>;
    segmentMap: ReturnType<typeof buildSegmentMap>;
    validSourceIds: ReadonlySet<string>;
  },
): PolicyReviewPayload {
  try {
    const parsed = parsePolicyReviewJson(raw);
    const validated = validatePolicyReviewPayload(parsed, {
      policyText: input.policyText,
      segments: input.segments,
      segmentMap: input.segmentMap,
      validSourceIds: input.validSourceIds,
    });
    // 模型 overallRisk 仅作诊断对比；最终值由服务器确定性聚合覆盖
    return finalizeOverallRisk(validated);
  } catch (error: unknown) {
    if (error instanceof PolicyReviewValidationError) {
      if (error.code === "REVIEW_INVALID_MODEL_OUTPUT") {
        throw new PolicyReviewGenerationError(
          "REVIEW_MODEL_INVALID_RESPONSE",
          REVIEW_MODEL_INVALID_RESPONSE_MESSAGE,
        );
      }
      throw new PolicyReviewGenerationError(error.code, error.message);
    }
    throw error;
  }
}

export function buildInsufficientEvidencePayload(): PolicyReviewPayload {
  const draft: PolicyReviewPayload = {
    overallRisk: "insufficient_evidence",
    summary: "当前知识库未检索到足以支持本次审查的规范依据",
    reviewScope: "本次审查因缺少相关规范来源，暂无法开展有依据的初步风险识别。",
    knownFacts: [],
    applicableStandards: [],
    riskItems: [],
    factualGaps: [
      "相关现行规范文本",
      "政策制定法律依据",
      "奖励、限制或准入条件的完整内容",
    ],
    exceptionsToVerify: [],
    recommendations: [
      "补充相关规范文件后重新审查",
      "核实政策依据与适用对象",
      "核实奖励、限制或准入条件",
      "重新执行初步审查",
    ],
    disclaimer: POLICY_REVIEW_DISCLAIMER,
    citedSourceIds: [],
  };

  return finalizeOverallRisk(draft, { insufficientEvidence: true });
}

export async function generatePolicyReview(input: {
  policyName: string;
  issuingAuthority: string;
  policyType: string;
  policyText: string;
  sources: PolicyReviewSource[];
}): Promise<{
  answer: PolicyReviewPayload;
  usedSources: PolicyReviewSource[];
  generationModel: string;
}> {
  const segments = segmentPolicyText(input.policyText);
  if (segments.length === 0) {
    throw new PolicyReviewGenerationError(
      "REVIEW_INVALID_MODEL_OUTPUT",
      "政策正文无法切分为有效段落",
    );
  }

  const segmentMap = buildSegmentMap(segments);
  const availableIds = listAvailableSegmentIds(segments);
  const { contextText, usedSources } = buildReviewSourceContext(input.sources);
  const validSourceIds = collectSourceIds(usedSources);
  const policyBlock = buildPolicyBlock({
    policyName: input.policyName,
    issuingAuthority: input.issuingAuthority,
    policyType: input.policyType,
    segments,
  });

  const userPrompt = buildReviewUserPrompt({
    policyBlock,
    sourceContext: contextText,
  });

  const validateInput = {
    policyText: input.policyText,
    segments,
    segmentMap,
    validSourceIds,
  };

  const first = await callModel(userPrompt);

  try {
    const answer = parseAndValidate(first.text, validateInput);
    return {
      answer,
      usedSources,
      generationModel: first.model,
    };
  } catch (error: unknown) {
    if (!(error instanceof PolicyReviewGenerationError)) {
      throw error;
    }

    // 仅允许一次修复调用；段落编号无效时明确可用范围
    const repairHint =
      error.code === "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED"
        ? [
            "上一次输出的policySegmentIds无效或不存在。",
            `可用政策段落编号仅限：${availableIds.join("、")}。`,
            "请只使用上述真实P编号，不得编造P编号，不得把S编号写入policySegmentIds。",
            "不得改变政策事实，不得增加新的规范来源编号。",
          ].join("")
        : `问题说明：${error.message}`;

    const repairPrompt = [
      userPrompt,
      "",
      "上一次JSON输出存在结构、政策段落定位或引用问题，请在不改变政策原文和来源编号集合的前提下修复并重新输出完整合法JSON。",
      repairHint,
    ].join("\n");

    const repaired = await callModel(repairPrompt);
    try {
      const answer = parseAndValidate(repaired.text, validateInput);
      return {
        answer,
        usedSources,
        generationModel: repaired.model,
      };
    } catch (repairError: unknown) {
      if (repairError instanceof PolicyReviewGenerationError) {
        if (
          repairError.code === "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED" ||
          error.code === "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED"
        ) {
          throw new PolicyReviewGenerationError(
            "REVIEW_POLICY_SEGMENT_VALIDATION_FAILED",
            "模型未能正确定位政策原文条款，请重新生成审查结果。",
          );
        }
        throw repairError;
      }
      throw new PolicyReviewGenerationError(
        "REVIEW_INVALID_MODEL_OUTPUT",
        "模型输出未通过服务端校验",
      );
    }
  }
}
