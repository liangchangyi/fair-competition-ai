import { createHash } from "node:crypto";

import { normalizePolicyInput } from "@/lib/review/validate-policy-input";

/**
 * 规范化政策文本后计算 SHA-256（小写十六进制）。
 * 仅用于完整性识别，不作为加密存储，不记录原文。
 */
export function normalizePolicyText(text: string): string {
  return normalizePolicyInput(text);
}

export function sha256PolicyText(text: string): {
  normalizedText: string;
  hash: string;
  charCount: number;
} {
  const normalizedText = normalizePolicyInput(text);
  const hash = createHash("sha256")
    .update(normalizedText, "utf8")
    .digest("hex");

  return {
    normalizedText,
    hash,
    charCount: normalizedText.length,
  };
}
