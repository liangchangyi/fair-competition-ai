import "server-only";

import type { User } from "@supabase/supabase-js";
import {
  extractPolicyText,
  PolicyTextExtractError,
} from "@/lib/files/extract-policy-text";
import type { createClient } from "@/lib/supabase/server";
import type {
  PolicyFileExtractionErrorCode,
  PolicyFileExtractionResult,
} from "@/types/policy-file-extraction";

export class PolicyFileExtractionServiceError extends Error {
  readonly code: PolicyFileExtractionErrorCode;
  readonly status: number;

  constructor(
    code: PolicyFileExtractionErrorCode,
    message: string,
    status: number,
  ) {
    super(message);
    this.name = "PolicyFileExtractionServiceError";
    this.code = code;
    this.status = status;
  }
}

type AuthSupabase = Awaited<ReturnType<typeof createClient>>;

/**
 * 从已上传政策文件提取正文（TXT / Markdown / DOCX / 文字层 PDF）。
 * 实现委托 {@link extractPolicyText}，与上传 API 共用同一提取链路。
 */
export async function extractPolicyFileText(input: {
  supabase: AuthSupabase;
  user: User;
  fileId: string;
}): Promise<PolicyFileExtractionResult> {
  try {
    const result = await extractPolicyText(input);
    return {
      fileId: result.fileId,
      originalFilename: result.originalFilename,
      status: "completed",
      text: result.text,
      characterCount: result.characterCount,
      encoding: result.encoding,
      normalizedLineEndings: true,
    };
  } catch (error: unknown) {
    if (error instanceof PolicyTextExtractError) {
      throw new PolicyFileExtractionServiceError(
        error.code,
        error.message,
        error.status,
      );
    }
    throw error;
  }
}
