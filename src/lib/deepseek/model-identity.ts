import type { DeepSeekModel } from "@/types/deepseek";

export const DEEPSEEK_MODEL_PROVIDER = "DeepSeek";

const DEFAULT_MODEL: DeepSeekModel = "deepseek-v4-flash";

const ALLOWED_MODELS = new Set<DeepSeekModel>([
  "deepseek-v4-flash",
  "deepseek-v4-pro",
]);

const DEPRECATED_MODELS = new Set(["deepseek-chat", "deepseek-reasoner"]);

/** 读取实际使用的 DeepSeek 模型名称（不读取 API Key） */
export function getDeepSeekModelName(): DeepSeekModel {
  const raw = process.env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL;

  if (DEPRECATED_MODELS.has(raw)) {
    throw new Error(`DEEPSEEK_MODEL不得使用已停止支持的模型：${raw}`);
  }

  if (!ALLOWED_MODELS.has(raw as DeepSeekModel)) {
    throw new Error("DEEPSEEK_MODEL必须为deepseek-v4-flash或deepseek-v4-pro");
  }

  return raw as DeepSeekModel;
}

export { DEFAULT_MODEL as DEFAULT_DEEPSEEK_MODEL };
