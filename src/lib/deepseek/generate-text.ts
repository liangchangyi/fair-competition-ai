import "server-only";

import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import { createDeepSeekClient } from "@/lib/deepseek/client";
import { getDeepSeekConfig } from "@/lib/deepseek/config";
import {
  DeepSeekServiceError,
  toDeepSeekServiceError,
} from "@/lib/deepseek/errors";
import type {
  DeepSeekGenerateInput,
  DeepSeekGenerateResult,
} from "@/types/deepseek";

const MAX_SYSTEM_PROMPT_LENGTH = 4_000;
const MAX_USER_PROMPT_LENGTH = 12_000;
const DEFAULT_MAX_TOKENS = 300;
const MIN_MAX_TOKENS = 1;
const MAX_MAX_TOKENS = 4_000;

type DeepSeekThinkingMode = {
  type: "disabled";
};

type DeepSeekChatCompletionCreateParams =
  ChatCompletionCreateParamsNonStreaming & {
    thinking?: DeepSeekThinkingMode;
  };

function toSdkChatParams(
  params: DeepSeekChatCompletionCreateParams,
): ChatCompletionCreateParamsNonStreaming {
  return params as ChatCompletionCreateParamsNonStreaming;
}

function normalizeTemperature(value: number | undefined): number {
  if (value === undefined) {
    return 0.1;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_INVALID_RESPONSE",
      message: "temperature必须为0至1之间的数值",
      status: 400,
    });
  }
  return value;
}

function normalizeMaxTokens(value: number | undefined): number {
  if (value === undefined) {
    return DEFAULT_MAX_TOKENS;
  }

  if (!Number.isInteger(value) || value < MIN_MAX_TOKENS || value > MAX_MAX_TOKENS) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_INVALID_RESPONSE",
      message: `maxTokens必须为${MIN_MAX_TOKENS}至${MAX_MAX_TOKENS}之间的整数`,
      status: 400,
    });
  }

  return value;
}

function validatePrompt(
  label: "systemPrompt" | "userPrompt",
  value: string,
  maxLength: number,
): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_INVALID_RESPONSE",
      message: `${label}不能为空`,
      status: 400,
    });
  }

  if (trimmed.length > maxLength) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_INVALID_RESPONSE",
      message: `${label}不得超过${maxLength}个字符`,
      status: 400,
    });
  }

  return trimmed;
}

function extractRequestId(response: {
  id?: string;
  _request_id?: string | null;
}): string | null {
  const direct =
    typeof response._request_id === "string" && response._request_id.length > 0
      ? response._request_id
      : typeof response.id === "string" && response.id.length > 0
        ? response.id
        : null;

  if (direct && direct.length <= 128) {
    return direct;
  }

  return null;
}

export async function generateText(
  input: DeepSeekGenerateInput,
): Promise<DeepSeekGenerateResult> {
  const systemPrompt = validatePrompt(
    "systemPrompt",
    input.systemPrompt,
    MAX_SYSTEM_PROMPT_LENGTH,
  );
  const userPrompt = validatePrompt(
    "userPrompt",
    input.userPrompt,
    input.maxUserPromptLength ?? MAX_USER_PROMPT_LENGTH,
  );
  const maxTokens = normalizeMaxTokens(input.maxTokens);
  const temperature = normalizeTemperature(input.temperature);

  try {
    const config = getDeepSeekConfig();
    const client = createDeepSeekClient();

    const requestBody: DeepSeekChatCompletionCreateParams = {
      model: config.model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
      stream: false,
      thinking: { type: "disabled" },
      ...(input.responseFormat === "json_object"
        ? { response_format: { type: "json_object" as const } }
        : {}),
    };

    const response = await client.chat.completions.create(
      toSdkChatParams(requestBody),
    );

    const choice = response.choices[0];
    const content = choice?.message?.content;

    if (typeof content !== "string" || content.trim().length === 0) {
      throw new DeepSeekServiceError({
        code: "DEEPSEEK_INVALID_RESPONSE",
        message: messageForInvalidResponse(),
        status: 502,
        requestId: extractRequestId(response) ?? undefined,
      });
    }

    return {
      text: content.trim(),
      model: response.model || config.model,
      tokenUsage: response.usage?.total_tokens ?? null,
      requestId: extractRequestId(response),
    };
  } catch (error: unknown) {
    throw toDeepSeekServiceError(error);
  }
}

function messageForInvalidResponse(): string {
  return "DeepSeek返回的数据结构不符合预期";
}
