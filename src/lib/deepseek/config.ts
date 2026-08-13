import "server-only";

import { DeepSeekServiceError } from "@/lib/deepseek/errors";
import type { DeepSeekModel } from "@/types/deepseek";
import { getDeepSeekModelName } from "@/lib/deepseek/model-identity";

const DEFAULT_BASE_URL = "https://api.deepseek.com";

export type DeepSeekConfig = Readonly<{
  apiKey: string;
  baseURL: string;
  model: DeepSeekModel;
}>;

export type DeepSeekEnvVarName =
  | "DEEPSEEK_API_KEY"
  | "DEEPSEEK_BASE_URL"
  | "DEEPSEEK_MODEL";

export function getMissingDeepSeekEnvVars(): DeepSeekEnvVarName[] {
  const missing: DeepSeekEnvVarName[] = [];

  if (!process.env.DEEPSEEK_API_KEY?.trim()) {
    missing.push("DEEPSEEK_API_KEY");
  }

  return missing;
}

function resolveModel(): DeepSeekModel {
  try {
    return getDeepSeekModelName();
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "DEEPSEEK_MODEL配置无效";
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_CONFIG_MISSING",
      message,
      status: 500,
    });
  }
}

export { getDeepSeekModelName } from "@/lib/deepseek/model-identity";
export { DEEPSEEK_MODEL_PROVIDER } from "@/lib/deepseek/model-identity";

export function getDeepSeekConfig(): DeepSeekConfig {
  const missing = getMissingDeepSeekEnvVars();
  if (missing.length > 0) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_CONFIG_MISSING",
      message: `缺少环境变量：${missing.join("、")}`,
      status: 500,
    });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new DeepSeekServiceError({
      code: "DEEPSEEK_CONFIG_MISSING",
      message: "缺少环境变量：DEEPSEEK_API_KEY",
      status: 500,
    });
  }

  const baseURL = process.env.DEEPSEEK_BASE_URL?.trim() || DEFAULT_BASE_URL;
  const model = resolveModel();

  return Object.freeze({
    apiKey,
    baseURL,
    model,
  });
}
