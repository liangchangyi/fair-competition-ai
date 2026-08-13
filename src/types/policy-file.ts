export type PolicyFileUploadStatus =
  | "pending"
  | "uploaded"
  | "failed"
  | "deleted";

/** 与上传状态同义，供外部统一引用 */
export type PolicyFileStatus = PolicyFileUploadStatus;

export type PolicyFileParseStatus =
  | "not_started"
  | "pending"
  | "completed"
  | "failed"
  | "unsupported";

export type PolicyFileExtension = "pdf" | "docx" | "doc" | "txt" | "md";

export type PolicyFile = {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileExtension: PolicyFileExtension;
  sizeBytes: number;
  uploadStatus: PolicyFileUploadStatus;
  parseStatus: PolicyFileParseStatus;
  reviewTaskId: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type PolicyFileUploadInput = {
  file: File;
  reviewTaskId?: string | null;
};

export type PolicyFileUploadResult = {
  ok: true;
  file: PolicyFile;
};

export type PolicyFileErrorCode =
  | "FILE_UNAUTHENTICATED"
  | "FILE_AUTH_SESSION_ERROR"
  | "FILE_MISSING"
  | "FILE_EMPTY"
  | "FILE_TOO_LARGE"
  | "FILE_NAME_INVALID"
  | "FILE_TYPE_UNSUPPORTED"
  | "FILE_MIME_MISMATCH"
  | "FILE_SIGNATURE_INVALID"
  | "FILE_REVIEW_TASK_NOT_FOUND"
  | "FILE_PERMISSION_DENIED"
  | "FILE_REGISTER_FAILED"
  | "FILE_UPLOAD_FAILED"
  | "FILE_METADATA_UPDATE_FAILED"
  | "FILE_METADATA_READ_FAILED"
  | "FILE_ROLLBACK_FAILED"
  | "FILE_NOT_FOUND"
  | "FILE_NOT_READY"
  | "FILE_DOWNLOAD_FAILED"
  | "FILE_DOWNLOAD_NAME_INVALID"
  | "FILE_DELETE_FAILED"
  | "FILE_BUCKET_MISSING"
  | "FILE_LIST_DATA_UNAVAILABLE"
  | "FILE_DATA_UNAVAILABLE"
  | "FILE_UNKNOWN_ERROR";

export type PolicyFileError = {
  ok: false;
  code: PolicyFileErrorCode;
  message: string;
};

/** 代理下载成功时接口直接返回文件字节；错误时返回 JSON */
export type PolicyFileDownloadResult = PolicyFileError;

export type PolicyFileListResult =
  | {
      ok: true;
      files: PolicyFile[];
    }
  | PolicyFileError;

export type PolicyFileUploadResponse = PolicyFileUploadResult | PolicyFileError;

export type PolicyFileDeleteResult =
  | { ok: true }
  | PolicyFileError;

export type PolicyFileLinkResult =
  | { ok: true; file: PolicyFile }
  | PolicyFileError;

export const POLICY_FILE_MAX_BYTES = 20 * 1024 * 1024;
export const POLICY_FILE_SIGNED_URL_SECONDS = 60;
export const POLICY_FILE_BUCKET = "policy-files";

export const POLICY_FILE_ALLOWED_EXTENSIONS = [
  "pdf",
  "docx",
  "doc",
  "txt",
  "md",
] as const;

export const POLICY_FILE_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "text/markdown",
] as const;
