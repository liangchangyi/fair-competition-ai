import type { PolicyFile } from "@/types/policy-file";

export type PolicyFileExtractionStatus =
  | "completed"
  | "unsupported"
  | "failed";

export interface PolicyFileExtractionResult {
  fileId: string;
  originalFilename: string;
  status: PolicyFileExtractionStatus;
  text: string | null;
  characterCount: number;
  encoding: "utf-8" | null;
  normalizedLineEndings: boolean;
}

export type PolicyFileExtractionErrorCode =
  | "FILE_EXTRACT_UNAUTHENTICATED"
  | "FILE_EXTRACT_AUTH_SESSION_ERROR"
  | "FILE_EXTRACT_NOT_FOUND"
  | "FILE_EXTRACT_NOT_READY"
  | "FILE_EXTRACT_UNSUPPORTED"
  | "FILE_EXTRACT_TYPE_UNSUPPORTED"
  | "FILE_EXTRACT_CONTENT_TYPE_MISMATCH"
  | "FILE_EXTRACT_RTF_UNSUPPORTED"
  | "FILE_EXTRACT_DOCX_INVALID"
  | "FILE_EXTRACT_PDF_INVALID"
  | "FILE_EXTRACT_PDF_PASSWORD_REQUIRED"
  | "FILE_EXTRACT_PDF_TOO_MANY_PAGES"
  | "FILE_EXTRACT_PDF_OCR_REQUIRED"
  | "FILE_EXTRACT_TOO_LARGE"
  | "FILE_EXTRACT_EMPTY"
  | "FILE_EXTRACT_INVALID_UTF8"
  | "FILE_EXTRACT_BINARY_CONTENT"
  | "FILE_EXTRACT_DOWNLOAD_FAILED"
  | "FILE_EXTRACT_STORAGE_DOWNLOAD_FAILED"
  | "FILE_EXTRACT_PERMISSION_DENIED"
  | "FILE_EXTRACT_DATA_UNAVAILABLE"
  | "FILE_EXTRACT_METADATA_UPDATE_FAILED"
  | "FILE_EXTRACT_STATUS_UPDATE_FAILED"
  | "FILE_EXTRACT_DATA_UNAVAILABLE"
  | "FILE_EXTRACT_UNKNOWN_ERROR";

export type PolicyFileExtractionError = {
  ok: false;
  error: {
    code: PolicyFileExtractionErrorCode;
    message: string;
  };
  /** 解析状态已写入数据库时，附带刷新后的安全元数据 */
  file?: PolicyFile;
};

/** 与 POST /api/files/policy/[fileId]/extract-text 成功响应一致 */
export type PolicyFileExtractionSuccess = {
  ok: true;
  fileId: string;
  originalFilename: string;
  text: string;
  characterCount: number;
  encoding: "utf-8";
  file: PolicyFile;
};

export type PolicyFileExtractTextResponse =
  | PolicyFileExtractionSuccess
  | PolicyFileExtractionError;

/** 提取正文最大字符数，与审查文本框上限一致 */
export const POLICY_FILE_EXTRACT_MAX_CHARS = 30_000;

/** 可提取正文的扩展名（其余格式仅保存不提取） */
export const POLICY_FILE_EXTRACTABLE_EXTENSIONS = [
  "txt",
  "md",
  "markdown",
  "docx",
  "pdf",
] as const;

export function isExtractablePolicyFileExtension(
  extension: string,
): extension is (typeof POLICY_FILE_EXTRACTABLE_EXTENSIONS)[number] {
  return (POLICY_FILE_EXTRACTABLE_EXTENSIONS as readonly string[]).includes(
    extension.toLowerCase(),
  );
}
