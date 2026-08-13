import "server-only";

import type { User } from "@supabase/supabase-js";
import mammoth from "mammoth";
import {
  extractPdfPlainText,
  PdfTextExtractError,
} from "@/lib/files/extract-pdf-text";
import {
  isRtfDocumentText,
  normalizeExtractedPolicyText,
  PolicyTextValidationError,
  validateExtractedPolicyText,
} from "@/lib/files/normalize-policy-text";
import {
  POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
  POLICY_FILE_QUERY_NAMES,
} from "@/lib/files/policy-file-query-names";
import { logPolicyFileRead } from "@/lib/files/policy-file-read-log";
import {
  tryMapPolicyFileRow,
  type PolicyFileSafeRow,
} from "@/lib/files/upload-policy-file";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import type { createClient } from "@/lib/supabase/server";
import type { PolicyFile } from "@/types/policy-file";
import { POLICY_FILE_BUCKET } from "@/types/policy-file";
import type { PolicyFileExtractionErrorCode } from "@/types/policy-file-extraction";

export class PolicyTextExtractError extends Error {
  readonly code: PolicyFileExtractionErrorCode;
  readonly status: number;
  readonly file?: PolicyFile;

  constructor(
    code: PolicyFileExtractionErrorCode,
    message: string,
    status: number,
    file?: PolicyFile,
  ) {
    super(message);
    this.name = "PolicyTextExtractError";
    this.code = code;
    this.status = status;
    this.file = file;
  }
}

export type PolicyTextExtractSuccess = {
  ok: true;
  fileId: string;
  originalFilename: string;
  text: string;
  characterCount: number;
  encoding: "utf-8";
  file: PolicyFile;
};

type ExtractStage =
  | "authenticate"
  | "load_metadata"
  | "download_storage"
  | "detect_type"
  | "parse_text"
  | "normalize_text"
  | "update_status"
  | "build_response";

export type PolicyFileDetectedType =
  | "txt"
  | "markdown"
  | "docx"
  | "pdf"
  | "rtf"
  | "unknown";

type DetectedType = PolicyFileDetectedType;

export type PolicyBytesExtractSuccess = {
  text: string;
  characterCount: number;
  normalizedLineEndings: boolean;
  detectedType: Exclude<DetectedType, "unknown" | "rtf">;
};

export type PolicyBytesExtractFailure = {
  code: PolicyFileExtractionErrorCode;
  message: string;
  status: number;
  detectedType: DetectedType;
};

/**
 * 从文件字节解析政策正文（TXT / Markdown / DOCX / 文字层 PDF）。
 * 扩展名与 MIME 同时参与判定；成功后进入统一 normalize + validate。
 * 不含存储下载与 parse_status 更新。
 */
export async function extractPolicyTextFromBytes(input: {
  extension: string;
  mimeType: string;
  bytes: Uint8Array;
}): Promise<
  | { ok: true; data: PolicyBytesExtractSuccess }
  | { ok: false; error: PolicyBytesExtractFailure }
> {
  if (input.bytes.length === 0) {
    return {
      ok: false,
      error: {
        code: "FILE_EXTRACT_EMPTY",
        message: "文件中没有可提取的正文",
        status: 422,
        detectedType: "unknown",
      },
    };
  }

  const extension = input.extension.toLowerCase().replace(/^\./, "");
  const declared = detectDeclaredKind(extension, input.mimeType);
  const sniffed = detectBytesType(input.bytes);
  const resolved = resolveParseType(declared, sniffed, input.bytes);

  if (resolved === "mismatch") {
    return {
      ok: false,
      error: {
        code: "FILE_EXTRACT_CONTENT_TYPE_MISMATCH",
        message:
          "文件扩展名与实际文件内容不一致，请确认文件格式后重新上传。",
        status: 422,
        detectedType: sniffed === "unknown" ? "unknown" : sniffed,
      },
    };
  }

  if (resolved === "rtf") {
    return {
      ok: false,
      error: {
        code: "FILE_EXTRACT_RTF_UNSUPPORTED",
        message:
          "该文件是RTF富文本格式，不是纯文本。请将文件转换为UTF-8编码的TXT或Markdown后重新上传。",
        status: 422,
        detectedType: "rtf",
      },
    };
  }

  if (resolved === "unknown") {
    return {
      ok: false,
      error: {
        code: "FILE_EXTRACT_TYPE_UNSUPPORTED",
        message: "无法识别该文件的正文格式。",
        status: 415,
        detectedType: "unknown",
      },
    };
  }

  const detectedType: Exclude<DetectedType, "unknown" | "rtf"> = resolved;
  let decoded: string;

  if (detectedType === "pdf") {
    try {
      const pdfResult = await extractPdfPlainText(input.bytes);
      decoded = pdfResult.text;
    } catch (error: unknown) {
      if (error instanceof PdfTextExtractError) {
        return {
          ok: false,
          error: {
            code:
              error.code === "FILE_EXTRACT_UNKNOWN_ERROR"
                ? "FILE_EXTRACT_PDF_INVALID"
                : error.code,
            message:
              error.code === "FILE_EXTRACT_UNKNOWN_ERROR"
                ? "无法读取该PDF文件，文件可能已损坏或格式无效"
                : error.message,
            status: 422,
            detectedType: "pdf",
          },
        };
      }
      return {
        ok: false,
        error: {
          code: "FILE_EXTRACT_PDF_INVALID",
          message: "无法读取该PDF文件，文件可能已损坏或格式无效",
          status: 422,
          detectedType: "pdf",
        },
      };
    }
  } else if (detectedType === "docx") {
    try {
      decoded = await extractDocxPlainText(input.bytes);
    } catch {
      return {
        ok: false,
        error: {
          code: "FILE_EXTRACT_DOCX_INVALID",
          message: "无法读取该DOCX文件，文件可能已损坏或格式无效",
          status: 422,
          detectedType: "docx",
        },
      };
    }
  } else {
    const textResult = await decodePlainTextBytes(input.bytes);
    if (!textResult.ok) {
      return {
        ok: false,
        error: {
          code: textResult.code,
          message: textResult.message,
          status: 422,
          detectedType: detectedType,
        },
      };
    }
    decoded = textResult.text;
  }

  const normalized = normalizeExtractedPolicyText(decoded);

  try {
    validateExtractedPolicyText(normalized.text);
  } catch (validationError: unknown) {
    if (validationError instanceof PolicyTextValidationError) {
      const status =
        validationError.code === "FILE_EXTRACT_TOO_LARGE" ? 413 : 422;
      return {
        ok: false,
        error: {
          code: validationError.code,
          message: validationError.message,
          status,
          detectedType,
        },
      };
    }
    return {
      ok: false,
      error: {
        code: "FILE_EXTRACT_UNKNOWN_ERROR",
        message: "文件已保存，但正文解析发生未知异常。",
        status: 500,
        detectedType,
      },
    };
  }

  return {
    ok: true,
    data: {
      text: normalized.text,
      characterCount: normalized.characterCount,
      normalizedLineEndings: normalized.normalizedLineEndings,
      detectedType,
    },
  };
}

const TEXT_EXTENSIONS = ["txt", "md", "markdown"] as const;
/** 不可打印控制字符（保留 \t \n；\r 在规范化时统一） */
const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

type PolicyFileRow = {
  id: string;
  user_id: string;
  bucket_id: string;
  object_path: string;
  original_filename: string;
  mime_type: string;
  file_extension: string;
  upload_status: string;
  deleted_at: string | null;
  review_task_id: string | null;
  size_bytes: number;
  created_at: string;
  updated_at: string | null;
  parse_status: string | null;
};

type AuthSupabase = Awaited<ReturnType<typeof createClient>>;

function logExtract(input: {
  stage: ExtractStage;
  type?: DetectedType;
  errorCode?: PolicyFileExtractionErrorCode | "ok";
}): void {
  const parts = [
    "operation=policy-file-extract",
    `stage=${input.stage}`,
    `type=${input.type ?? "unknown"}`,
    `errorCode=${input.errorCode ?? "ok"}`,
  ];
  if (input.errorCode && input.errorCode !== "ok") {
    console.error(parts.join(" "));
    return;
  }
  if (process.env.NODE_ENV === "development") {
    console.debug(parts.join(" "));
  }
}

function looksLikePdf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function looksLikeZip(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
}

function zipContainsWordDocument(bytes: Uint8Array): boolean {
  // 在 ZIP 本地文件头中粗检 Word OOXML 路径，避免依赖完整解压
  const sample = Buffer.from(bytes.subarray(0, Math.min(bytes.length, 512_000)));
  const ascii = sample.toString("binary");
  return (
    ascii.includes("word/document.xml") ||
    ascii.includes("word/") ||
    ascii.includes("[Content_Types].xml")
  );
}

function isMostlyBinary(text: string): boolean {
  const sample = text.slice(0, 64 * 1024);
  if (sample.length === 0) return false;
  if (sample.includes("\u0000")) return true;
  const controlMatches = sample.match(CONTROL_CHAR_PATTERN);
  if (!controlMatches) return false;
  return controlMatches.length / sample.length > 0.02;
}

function extensionOf(row: PolicyFileRow): string {
  return row.file_extension.toLowerCase().replace(/^\./, "");
}

function detectDeclaredKind(
  extension: string,
  mimeType: string,
): DetectedType | "declared_unknown" {
  const ext = extension.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (ext === "pdf" || mime === "application/pdf") return "pdf";
  if (
    ext === "docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "docx";
  }
  if (ext === "md" || ext === "markdown" || mime === "text/markdown") {
    return "markdown";
  }
  if (
    (TEXT_EXTENSIONS as readonly string[]).includes(ext) ||
    mime === "text/plain"
  ) {
    return "txt";
  }
  return "declared_unknown";
}

function detectBytesType(bytes: Uint8Array): DetectedType {
  if (looksLikePdf(bytes)) return "pdf";
  if (looksLikeZip(bytes)) {
    return zipContainsWordDocument(bytes) ? "docx" : "unknown";
  }
  try {
    const head = new TextDecoder("utf-8", { fatal: false }).decode(
      bytes.subarray(0, Math.min(bytes.length, 4096)),
    );
    if (isRtfDocumentText(head) || /^\s*\{\\rtf/i.test(head)) {
      return "rtf";
    }
  } catch {
    // ignore
  }
  return "unknown";
}

function resolveParseType(
  declared: DetectedType | "declared_unknown",
  sniffed: DetectedType,
  bytes: Uint8Array,
): DetectedType | "mismatch" {
  if (declared === "pdf") {
    if (sniffed === "pdf") return "pdf";
    return "mismatch";
  }
  if (declared === "docx") {
    if (sniffed === "docx") return "docx";
    // ZIP 头正确但未扫到 word/ 时仍尝试 mammoth，由解析错误分类
    if (looksLikeZip(bytes)) return "docx";
    return "mismatch";
  }
  if (declared === "txt" || declared === "markdown") {
    if (sniffed === "rtf") return "rtf";
    if (sniffed === "pdf" || sniffed === "docx") return "mismatch";
    return declared;
  }
  if (sniffed === "pdf" || sniffed === "docx" || sniffed === "rtf") {
    return sniffed;
  }
  return "unknown";
}

function firstRpcRow(data: unknown): PolicyFileSafeRow | null {
  if (Array.isArray(data) && data.length > 0) {
    return data[0] as PolicyFileSafeRow;
  }
  if (data && typeof data === "object") {
    return data as PolicyFileSafeRow;
  }
  return null;
}

function unsupportedParseStatus(
  code: PolicyFileExtractionErrorCode,
): "failed" | "unsupported" {
  if (
    code === "FILE_EXTRACT_PDF_OCR_REQUIRED" ||
    code === "FILE_EXTRACT_RTF_UNSUPPORTED" ||
    code === "FILE_EXTRACT_TYPE_UNSUPPORTED" ||
    code === "FILE_EXTRACT_UNSUPPORTED" ||
    code === "FILE_EXTRACT_CONTENT_TYPE_MISMATCH"
  ) {
    return "unsupported";
  }
  return "failed";
}

async function updateParseStatus(
  supabase: AuthSupabase,
  fileId: string,
  parseStatus: "completed" | "failed" | "unsupported",
  parseErrorCode: PolicyFileExtractionErrorCode | null,
): Promise<PolicyFile | null> {
  const { data, error } = await supabase.rpc(
    "update_policy_file_parse_status",
    {
      p_file_id: fileId,
      p_parse_status: parseStatus,
      p_parse_error_code: parseErrorCode,
    },
  );

  if (error) {
    logExtract({
      stage: "update_status",
      errorCode: "FILE_EXTRACT_STATUS_UPDATE_FAILED",
    });
    return null;
  }

  return tryMapPolicyFileRow(firstRpcRow(data));
}

function fallbackFileMeta(
  row: PolicyFileRow,
  parseStatus: PolicyFile["parseStatus"],
): PolicyFile {
  return {
    id: row.id,
    reviewTaskId: row.review_task_id,
    originalFilename: row.original_filename,
    mimeType: row.mime_type,
    fileExtension: row.file_extension as PolicyFile["fileExtension"],
    sizeBytes: row.size_bytes,
    uploadStatus: row.upload_status as PolicyFile["uploadStatus"],
    parseStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

async function markAndThrow(
  supabase: AuthSupabase,
  row: PolicyFileRow,
  type: DetectedType,
  stage: ExtractStage,
  code: PolicyFileExtractionErrorCode,
  message: string,
  status: number,
): Promise<never> {
  logExtract({ stage, type, errorCode: code });
  const parseStatus = unsupportedParseStatus(code);
  const file = await updateParseStatus(supabase, row.id, parseStatus, code);
  throw new PolicyTextExtractError(
    code,
    message,
    status,
    file ?? fallbackFileMeta(row, parseStatus),
  );
}

/**
 * 仅提取 DOCX 纯文本；不转 HTML、不渲染样式、不提取图片、不执行宏或链接。
 */
async function extractDocxPlainText(bytes: Uint8Array): Promise<string> {
  try {
    const result = await mammoth.extractRawText({
      buffer: Buffer.from(bytes),
    });
    return typeof result.value === "string" ? result.value : "";
  } catch {
    throw new Error("DOCX_INVALID");
  }
}

async function decodePlainTextBytes(
  bytes: Uint8Array,
): Promise<
  | { ok: true; text: string }
  | { ok: false; code: PolicyFileExtractionErrorCode; message: string }
> {
  if (bytes.includes(0)) {
    return {
      ok: false,
      code: "FILE_EXTRACT_BINARY_CONTENT",
      message: "文件内容不是有效的纯文本",
    };
  }

  let decoded: string;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      code: "FILE_EXTRACT_INVALID_UTF8",
      message: "文件不是有效的 UTF-8 文本，请转换编码后重新上传",
    };
  }

  if (isMostlyBinary(decoded)) {
    return {
      ok: false,
      code: "FILE_EXTRACT_BINARY_CONTENT",
      message: "文件内容不是有效的纯文本",
    };
  }

  if (isRtfDocumentText(decoded) || /^\s*\{\\rtf/i.test(decoded)) {
    return {
      ok: false,
      code: "FILE_EXTRACT_RTF_UNSUPPORTED",
      message:
        "该文件是RTF富文本格式，不是纯文本。请将文件转换为UTF-8编码的TXT或Markdown后重新上传。",
    };
  }

  return { ok: true, text: decoded };
}

/**
 * 从已上传的 TXT / Markdown / DOCX / 文字层 PDF 政策文件提取纯文本正文。
 * 不将正文写入数据库；仅同步 parse_status / parse_error_code。
 * 客户端不得提交 object_path。
 */
export async function extractPolicyText(input: {
  supabase: AuthSupabase;
  user: User;
  fileId: string;
}): Promise<PolicyTextExtractSuccess> {
  const { supabase, user } = input;
  logExtract({ stage: "authenticate", errorCode: "ok" });

  logExtract({ stage: "load_metadata", errorCode: "ok" });
  const metadataStarted = performance.now();

  let metadataResult;
  try {
    metadataResult = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA,
      query: (signal) =>
        supabase
          .from("policy_files")
          .select(
            "id, user_id, bucket_id, object_path, original_filename, mime_type, file_extension, size_bytes, upload_status, parse_status, review_task_id, created_at, updated_at, deleted_at",
          )
          .eq("id", input.fileId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logPolicyFileRead({
        queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA,
        status: "data-unavailable",
        durationMs: Math.round(performance.now() - metadataStarted),
        errorCode: "FILE_EXTRACT_DATA_UNAVAILABLE",
      });
      logExtract({
        stage: "load_metadata",
        errorCode: "FILE_EXTRACT_DATA_UNAVAILABLE",
      });
      throw new PolicyTextExtractError(
        "FILE_EXTRACT_DATA_UNAVAILABLE",
        POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
        503,
      );
    }
    throw error;
  }

  if (metadataResult.error) {
    const normalized = (metadataResult.error.message ?? "").toLowerCase();
    if (
      metadataResult.error.code === "42501" ||
      normalized.includes("permission") ||
      normalized.includes("row-level security")
    ) {
      logExtract({
        stage: "load_metadata",
        errorCode: "FILE_EXTRACT_PERMISSION_DENIED",
      });
      throw new PolicyTextExtractError(
        "FILE_EXTRACT_PERMISSION_DENIED",
        "无权提取该文件正文",
        403,
      );
    }

    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA,
      status: "data-unavailable",
      durationMs: Math.round(performance.now() - metadataStarted),
      errorCode: "FILE_EXTRACT_DATA_UNAVAILABLE",
    });
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_DATA_UNAVAILABLE",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_DATA_UNAVAILABLE",
      POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
      503,
    );
  }

  const data = metadataResult.data;

  if (!data) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA,
      status: "not-found",
      durationMs: Math.round(performance.now() - metadataStarted),
      errorCode: "FILE_EXTRACT_NOT_FOUND",
    });
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_NOT_FOUND",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_NOT_FOUND",
      "文件不存在或无权访问",
      404,
    );
  }

  logPolicyFileRead({
    queryName: POLICY_FILE_QUERY_NAMES.EXTRACT_METADATA,
    status: "success",
    durationMs: Math.round(performance.now() - metadataStarted),
  });

  const row = data as PolicyFileRow;

  if (row.user_id !== user.id) {
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_PERMISSION_DENIED",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_PERMISSION_DENIED",
      "无权提取该文件正文",
      403,
    );
  }

  if (row.deleted_at !== null) {
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_NOT_FOUND",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_NOT_FOUND",
      "文件不存在或无权访问",
      404,
    );
  }

  if (row.upload_status !== "uploaded") {
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_NOT_READY",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_NOT_READY",
      "文件尚未上传完成，无法提取正文",
      409,
    );
  }

  if (row.bucket_id !== POLICY_FILE_BUCKET) {
    logExtract({
      stage: "load_metadata",
      errorCode: "FILE_EXTRACT_NOT_FOUND",
    });
    throw new PolicyTextExtractError(
      "FILE_EXTRACT_NOT_FOUND",
      "文件不存在或无权访问",
      404,
    );
  }

  logExtract({ stage: "download_storage", errorCode: "ok" });
  const { data: blob, error: downloadError } = await supabase.storage
    .from(POLICY_FILE_BUCKET)
    .download(row.object_path);

  if (downloadError || !blob) {
    return await markAndThrow(
      supabase,
      row,
      "unknown",
      "download_storage",
      "FILE_EXTRACT_STORAGE_DOWNLOAD_FAILED",
      "文件已保存，但读取文件内容失败，请稍后重试。",
      502,
    );
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());

  logExtract({ stage: "detect_type", errorCode: "ok" });
  const extension = extensionOf(row);
  const parsed = await extractPolicyTextFromBytes({
    extension,
    mimeType: row.mime_type,
    bytes,
  });

  if (!parsed.ok) {
    const stage: ExtractStage =
      parsed.error.code === "FILE_EXTRACT_EMPTY"
        ? "download_storage"
        : parsed.error.code === "FILE_EXTRACT_CONTENT_TYPE_MISMATCH" ||
            parsed.error.code === "FILE_EXTRACT_RTF_UNSUPPORTED" ||
            parsed.error.code === "FILE_EXTRACT_TYPE_UNSUPPORTED"
          ? "detect_type"
          : parsed.error.code === "FILE_EXTRACT_TOO_LARGE"
            ? "normalize_text"
            : "parse_text";
    return await markAndThrow(
      supabase,
      row,
      parsed.error.detectedType,
      stage,
      parsed.error.code,
      parsed.error.message,
      parsed.error.status,
    );
  }

  const { detectedType } = parsed.data;
  logExtract({ stage: "parse_text", type: detectedType, errorCode: "ok" });
  logExtract({ stage: "normalize_text", type: detectedType, errorCode: "ok" });
  logExtract({ stage: "update_status", type: detectedType, errorCode: "ok" });
  let file = await updateParseStatus(supabase, row.id, "completed", null);
  if (!file) {
    file = await updateParseStatus(supabase, row.id, "completed", null);
  }
  if (!file) {
    // 正文已成功提取：不因状态更新失败而丢弃正文
    logExtract({
      stage: "update_status",
      type: detectedType,
      errorCode: "FILE_EXTRACT_STATUS_UPDATE_FAILED",
    });
    file = fallbackFileMeta(row, "completed");
  }

  logExtract({
    stage: "build_response",
    type: detectedType,
    errorCode: "ok",
  });

  return {
    ok: true,
    fileId: row.id,
    originalFilename: row.original_filename,
    text: parsed.data.text,
    characterCount: parsed.data.characterCount,
    encoding: "utf-8",
    file,
  };
}
