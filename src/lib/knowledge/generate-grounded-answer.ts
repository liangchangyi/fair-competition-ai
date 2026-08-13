import "server-only";

import {
  GROUNDED_ANSWER_SYSTEM_PROMPT,
  buildGroundedContext,
  buildGroundedUserPrompt,
  collectValidSourceIds,
} from "@/lib/knowledge/answer-context";
import {
  AnswerPayloadValidationError,
  parseAnswerPayloadJson,
  validateAnswerCitations,
  validateAnswerPayload,
} from "@/lib/knowledge/validate-answer-payload";
import { generateText } from "@/lib/deepseek/generate-text";
import { DeepSeekServiceError } from "@/lib/deepseek/errors";
import type {
  KnowledgeAnswerPayload,
  KnowledgeAnswerSource,
} from "@/types/knowledge-answer";

export class GroundedAnswerGenerationError extends Error {
  readonly code:
    | "ANSWER_MODEL_FAILED"
    | "ANSWER_INVALID_MODEL_OUTPUT"
    | "ANSWER_CITATION_VALIDATION_FAILED";
  readonly status: number;

  constructor(
    code: GroundedAnswerGenerationError["code"],
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "GroundedAnswerGenerationError";
    this.code = code;
    this.status = status;
  }
}

const GENERATION_MAX_TOKENS = 1_600;
const GROUNDED_USER_PROMPT_MAX_LENGTH = 28_000;

function buildRepairUserPrompt(input: {
  question: string;
  contextText: string;
  issues: string[];
}): string {
  return [
    buildGroundedUserPrompt({
      question: input.question,
      contextText: input.contextText,
    }),
    "",
    "上一次JSON输出存在以下结构或引用问题，请在不改变来源编号集合的前提下修复：",
    ...input.issues.map((issue) => `- ${issue}`),
    "请重新输出完整合法JSON。",
  ].join("\n");
}

async function callModel(userPrompt: string): Promise<{
  text: string;
  model: string;
}> {
  try {
    const result = await generateText({
      systemPrompt: GROUNDED_ANSWER_SYSTEM_PROMPT,
      userPrompt,
      maxTokens: GENERATION_MAX_TOKENS,
      responseFormat: "json_object",
      maxUserPromptLength: GROUNDED_USER_PROMPT_MAX_LENGTH,
      temperature: 0.1,
    });

    return {
      text: result.text,
      model: result.model,
    };
  } catch (error: unknown) {
    if (error instanceof DeepSeekServiceError) {
      throw new GroundedAnswerGenerationError(
        "ANSWER_MODEL_FAILED",
        "模型生成失败，请稍后重试",
        error.status,
      );
    }
    throw new GroundedAnswerGenerationError(
      "ANSWER_MODEL_FAILED",
      "模型生成失败，请稍后重试",
      502,
    );
  }
}

function parseAndValidatePayload(
  raw: string,
  validSourceIds: ReadonlySet<string>,
): KnowledgeAnswerPayload {
  try {
    const parsed = parseAnswerPayloadJson(raw);
    return validateAnswerPayload(parsed, validSourceIds);
  } catch (error: unknown) {
    if (error instanceof AnswerPayloadValidationError) {
      throw new GroundedAnswerGenerationError(
        "ANSWER_INVALID_MODEL_OUTPUT",
        "模型输出结构不符合要求",
        502,
      );
    }
    throw error;
  }
}

export async function generateGroundedKnowledgeAnswer(input: {
  question: string;
  sources: KnowledgeAnswerSource[];
}): Promise<{
  answer: KnowledgeAnswerPayload;
  usedSourceCount: number;
  generationModel: string;
}> {
  const { contextText, usedSources, usedSourceCount } = buildGroundedContext(
    input.sources,
  );
  const validSourceIds = collectValidSourceIds(usedSources);

  const initialPrompt = buildGroundedUserPrompt({
    question: input.question,
    contextText,
  });

  const firstResult = await callModel(initialPrompt);
  let payload = parseAndValidatePayload(firstResult.text, validSourceIds);
  let issues = validateAnswerCitations(payload);

  if (issues.length > 0) {
    const repairPrompt = buildRepairUserPrompt({
      question: input.question,
      contextText,
      issues: issues.map((issue) => issue.message),
    });

    const repairResult = await callModel(repairPrompt);
    payload = parseAndValidatePayload(repairResult.text, validSourceIds);
    issues = validateAnswerCitations(payload);

    if (issues.length > 0) {
      throw new GroundedAnswerGenerationError(
        "ANSWER_CITATION_VALIDATION_FAILED",
        "模型引用未通过服务端校验，请查看检索来源后人工复核",
        502,
      );
    }

    return {
      answer: payload,
      usedSourceCount,
      generationModel: repairResult.model,
    };
  }

  return {
    answer: payload,
    usedSourceCount,
    generationModel: firstResult.model,
  };
}
