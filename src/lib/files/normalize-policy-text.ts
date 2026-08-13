import type { PolicyFileExtractionErrorCode } from "@/types/policy-file-extraction";
import { POLICY_FILE_EXTRACT_MAX_CHARS } from "@/types/policy-file-extraction";

export class PolicyTextValidationError extends Error {
  readonly code: PolicyFileExtractionErrorCode;

  constructor(code: PolicyFileExtractionErrorCode, message: string) {
    super(message);
    this.name = "PolicyTextValidationError";
    this.code = code;
  }
}

export type NormalizedPolicyText = {
  text: string;
  characterCount: number;
  normalizedLineEndings: boolean;
};

/**
 * 检测解码后的文本是否为 RTF 富文本文档（含误用 .txt 扩展名的情况）。
 * 不依赖扩展名或 MIME；不解析 RTF 正文。
 */
export function isRtfDocumentText(decodedText: string): boolean {
  const normalizedStart = decodedText.replace(/^\uFEFF/, "").trimStart();
  return /^\{\\rtf\d*/i.test(normalizedStart);
}

/**
 * 规范化提取的政策正文：
 * 去除 UTF-8 BOM，统一换行为 \n，去除首尾空白。
 * 不渲染/执行 Markdown，不解析链接，不改动正文内部段落和中文标点。
 */
export function normalizeExtractedPolicyText(raw: string): NormalizedPolicyText {
  const withoutBom = raw.startsWith("\uFEFF") ? raw.slice(1) : raw;
  const hadCarriageReturn = withoutBom.includes("\r");
  const unifiedLineEndings = withoutBom.replace(/\r\n?/g, "\n");
  const text = unifiedLineEndings.trim();

  return {
    text,
    characterCount: text.length,
    normalizedLineEndings: hadCarriageReturn,
  };
}

/**
 * 校验规范化后的政策正文。
 * 拒绝：空字节、空文本、少于2个有效字符、超过30000字符。
 * 超长不静默截断，直接拒绝。
 */
export function validateExtractedPolicyText(text: string): void {
  if (text.includes("\u0000")) {
    throw new PolicyTextValidationError(
      "FILE_EXTRACT_BINARY_CONTENT",
      "文件内容不是有效的纯文本。",
    );
  }

  const effectiveCharacterCount = text.replace(/\s/g, "").length;
  if (text.length === 0 || effectiveCharacterCount < 2) {
    throw new PolicyTextValidationError(
      "FILE_EXTRACT_EMPTY",
      "文件中没有可提取的正文。",
    );
  }

  if (text.length > POLICY_FILE_EXTRACT_MAX_CHARS) {
    throw new PolicyTextValidationError(
      "FILE_EXTRACT_TOO_LARGE",
      "文件正文超过30000字符，请精简后重新上传或手动粘贴需要审查的内容。",
    );
  }
}
