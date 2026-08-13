import type {
  PolicyFileErrorCode,
  PolicyFileExtension,
} from "@/types/policy-file";
import {
  POLICY_FILE_ALLOWED_EXTENSIONS,
  POLICY_FILE_MAX_BYTES,
} from "@/types/policy-file";

export type ValidatedPolicyFileMeta = {
  originalFilename: string;
  extension: PolicyFileExtension;
  mimeType: string;
  sizeBytes: number;
};

export class PolicyFileValidationError extends Error {
  readonly code: PolicyFileErrorCode;

  constructor(code: PolicyFileErrorCode, message: string) {
    super(message);
    this.name = "PolicyFileValidationError";
    this.code = code;
  }
}

const EXT_MIME: Record<PolicyFileExtension, readonly string[]> = {
  pdf: ["application/pdf"],
  docx: [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
  ],
  doc: ["application/msword", "application/octet-stream"],
  txt: ["text/plain", "application/octet-stream"],
  md: ["text/markdown", "text/plain", "application/octet-stream"],
};

const CANONICAL_MIME: Record<PolicyFileExtension, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  txt: "text/plain",
  md: "text/markdown",
};

function isAllowedExtension(value: string): value is PolicyFileExtension {
  return (POLICY_FILE_ALLOWED_EXTENSIONS as readonly string[]).includes(value);
}

export function sanitizeOriginalFilename(filename: string): string {
  const trimmed = filename.trim();
  if (!trimmed || trimmed.length > 255) {
    throw new PolicyFileValidationError(
      "FILE_NAME_INVALID",
      "文件名无效",
    );
  }

  if (/[\\/\x00-\x1f]/.test(trimmed) || trimmed.includes("..")) {
    throw new PolicyFileValidationError(
      "FILE_NAME_INVALID",
      "文件名包含非法字符",
    );
  }

  return trimmed;
}

export function extractExtension(filename: string): PolicyFileExtension {
  const parts = filename.toLowerCase().split(".");
  if (parts.length < 2) {
    throw new PolicyFileValidationError(
      "FILE_TYPE_UNSUPPORTED",
      "不支持的文件类型",
    );
  }
  const ext = parts[parts.length - 1];
  if (!isAllowedExtension(ext)) {
    throw new PolicyFileValidationError(
      "FILE_TYPE_UNSUPPORTED",
      "仅支持 PDF、DOC、DOCX、TXT、Markdown",
    );
  }
  return ext;
}

function startsWithBytes(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

function detectBySignature(
  bytes: Uint8Array,
  extension: PolicyFileExtension,
): void {
  if (extension === "pdf") {
    const header = new TextDecoder("ascii").decode(bytes.slice(0, 5));
    if (header !== "%PDF-") {
      throw new PolicyFileValidationError(
        "FILE_SIGNATURE_INVALID",
        "文件内容与PDF格式不符",
      );
    }
    return;
  }

  if (extension === "docx") {
    // ZIP header PK
    if (!startsWithBytes(bytes, [0x50, 0x4b])) {
      throw new PolicyFileValidationError(
        "FILE_SIGNATURE_INVALID",
        "文件内容与DOCX格式不符",
      );
    }
    return;
  }

  if (extension === "doc") {
    if (
      !startsWithBytes(bytes, [
        0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
      ])
    ) {
      throw new PolicyFileValidationError(
        "FILE_SIGNATURE_INVALID",
        "文件内容与DOC格式不符",
      );
    }
    return;
  }

  // txt / md
  if (bytes.includes(0)) {
    throw new PolicyFileValidationError(
      "FILE_SIGNATURE_INVALID",
      "文本文件不得包含空字节",
    );
  }

  try {
    const sample = bytes.slice(0, Math.min(bytes.length, 64 * 1024));
    new TextDecoder("utf-8", { fatal: true }).decode(sample);
  } catch {
    throw new PolicyFileValidationError(
      "FILE_SIGNATURE_INVALID",
      "文本文件必须为UTF-8编码",
    );
  }
}

export function validatePolicyFileMeta(input: {
  filename: string;
  browserMime: string;
  sizeBytes: number;
}): ValidatedPolicyFileMeta {
  if (input.sizeBytes <= 0) {
    throw new PolicyFileValidationError("FILE_EMPTY", "不能上传空文件");
  }
  if (input.sizeBytes > POLICY_FILE_MAX_BYTES) {
    throw new PolicyFileValidationError(
      "FILE_TOO_LARGE",
      "文件大小不能超过20MB",
    );
  }

  const originalFilename = sanitizeOriginalFilename(input.filename);
  const extension = extractExtension(originalFilename);
  const browserMime = (input.browserMime || "").toLowerCase().trim();

  const allowedMimes = EXT_MIME[extension];
  if (
    browserMime &&
    browserMime !== "application/octet-stream" &&
    !allowedMimes.includes(browserMime)
  ) {
    throw new PolicyFileValidationError(
      "FILE_MIME_MISMATCH",
      "文件扩展名与类型不一致",
    );
  }

  return {
    originalFilename,
    extension,
    mimeType: CANONICAL_MIME[extension],
    sizeBytes: input.sizeBytes,
  };
}

export function validatePolicyFileBytes(
  bytes: Uint8Array,
  meta: ValidatedPolicyFileMeta,
): void {
  if (bytes.byteLength <= 0) {
    throw new PolicyFileValidationError("FILE_EMPTY", "不能上传空文件");
  }
  if (bytes.byteLength > POLICY_FILE_MAX_BYTES) {
    throw new PolicyFileValidationError(
      "FILE_TOO_LARGE",
      "文件大小不能超过20MB",
    );
  }
  if (bytes.byteLength !== meta.sizeBytes) {
    throw new PolicyFileValidationError(
      "FILE_UNKNOWN_ERROR",
      "文件大小校验失败",
    );
  }

  detectBySignature(bytes, meta.extension);
}
