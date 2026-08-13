import "server-only";

import type { User } from "@supabase/supabase-js";
import { sha256FileBytes } from "@/lib/files/file-hash";
import {
  PolicyFileValidationError,
  validatePolicyFileBytes,
  validatePolicyFileMeta,
} from "@/lib/files/policy-file-validation";
import type { createClient } from "@/lib/supabase/server";
import type {
  PolicyFile,
  PolicyFileErrorCode,
  PolicyFileExtension,
  PolicyFileParseStatus,
  PolicyFileUploadStatus,
} from "@/types/policy-file";
import { POLICY_FILE_BUCKET } from "@/types/policy-file";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type PolicyFileUploadStage =
  | "validate"
  | "register_metadata"
  | "upload_storage"
  | "mark_uploaded"
  | "read_metadata"
  | "complete";

export class PolicyFileServiceError extends Error {
  readonly code: PolicyFileErrorCode;
  readonly status: number;
  readonly stage?: PolicyFileUploadStage;
  readonly rpcCode?: string;

  constructor(
    code: PolicyFileErrorCode,
    message: string,
    status: number,
    options?: {
      stage?: PolicyFileUploadStage;
      rpcCode?: string;
    },
  ) {
    super(message);
    this.name = "PolicyFileServiceError";
    this.code = code;
    this.status = status;
    this.stage = options?.stage;
    this.rpcCode = options?.rpcCode;
  }
}

/** 安全元数据行（不含 object_path / bucket_id / sha256 / user_id） */
export type PolicyFileSafeRow = {
  id: string;
  review_task_id: string | null;
  original_filename: string;
  mime_type: string;
  file_extension: string;
  size_bytes: number | string;
  upload_status: string;
  parse_status: string;
  created_at: string;
  updated_at?: string;
};

type RegisterRow = {
  file_id: string;
  object_path: string;
  stored_filename: string;
  bucket_id: string;
};

const SAFE_POLICY_FILE_SELECT =
  "id, review_task_id, original_filename, mime_type, file_extension, size_bytes, upload_status, parse_status, created_at, updated_at";

function logUpload(input: {
  stage: PolicyFileUploadStage;
  status: "ok" | "failed";
  code?: string;
  rpcCode?: string;
  cleanupStatus?: "ok" | "failed";
}): void {
  const parts = [
    "operation=policy-file-upload",
    `stage=${input.stage}`,
    `status=${input.status}`,
  ];
  if (input.code) parts.push(`code=${input.code}`);
  if (input.rpcCode) parts.push(`rpcCode=${input.rpcCode}`);
  if (input.cleanupStatus) parts.push(`cleanupStatus=${input.cleanupStatus}`);
  console.error(parts.join(" "));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function asNullableString(value: unknown): string | null {
  if (value === null) return null;
  return typeof value === "string" ? value : null;
}

function asSizeBytes(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * 将数据库 snake_case 安全字段映射为前端 camelCase。
 * 不假设 Supabase 自动转换字段名。
 */
export function mapPolicyFileRow(row: PolicyFileSafeRow): PolicyFile {
  const mapped = tryMapPolicyFileRow(row);
  if (!mapped) {
    throw new PolicyFileServiceError(
      "FILE_METADATA_READ_FAILED",
      "文件状态已更新，但文件信息读取失败",
      502,
      { stage: "read_metadata" },
    );
  }
  return mapped;
}

export function tryMapPolicyFileRow(row: unknown): PolicyFile | null {
  if (!isRecord(row)) return null;

  const id = asNonEmptyString(row.id);
  const originalFilename = asNonEmptyString(row.original_filename);
  const mimeType = asNonEmptyString(row.mime_type);
  const fileExtension = asNonEmptyString(row.file_extension);
  const sizeBytes = asSizeBytes(row.size_bytes);
  const uploadStatus = asNonEmptyString(row.upload_status);
  const parseStatus = asNonEmptyString(row.parse_status);
  const createdAt = asNonEmptyString(row.created_at);
  const reviewTaskId = asNullableString(row.review_task_id);
  const updatedAt = asNullableString(row.updated_at) ?? undefined;

  if (
    !id ||
    !originalFilename ||
    !mimeType ||
    !fileExtension ||
    sizeBytes === null ||
    !uploadStatus ||
    !parseStatus ||
    !createdAt
  ) {
    return null;
  }

  return {
    id,
    originalFilename,
    mimeType,
    fileExtension: fileExtension as PolicyFileExtension,
    sizeBytes,
    uploadStatus: uploadStatus as PolicyFileUploadStatus,
    parseStatus: parseStatus as PolicyFileParseStatus,
    reviewTaskId,
    createdAt,
    updatedAt,
  };
}

function mapValidationError(
  error: PolicyFileValidationError,
): PolicyFileServiceError {
  return new PolicyFileServiceError(error.code, error.message, 400, {
    stage: "validate",
  });
}

function firstRpcRow<T>(data: T[] | T | null): T | null {
  if (data == null) return null;
  if (Array.isArray(data)) {
    return data.length > 0 ? data[0] : null;
  }
  return data;
}

async function rollbackUploadedObject(input: {
  supabase: SupabaseServerClient;
  fileId: string;
  objectPath: string;
}): Promise<"ok" | "failed"> {
  const { error: removeError } = await input.supabase.storage
    .from(POLICY_FILE_BUCKET)
    .remove([input.objectPath]);

  await input.supabase.rpc("mark_policy_file_failed", {
    p_file_id: input.fileId,
    p_safe_error_code: "FILE_METADATA_UPDATE_FAILED",
  });

  if (removeError) {
    return "failed";
  }
  return "ok";
}

/**
 * 上传政策文件。
 * 必须使用路由层已通过 Cookie Session 验证的同一个 supabase 客户端与 user，
 * 不得在本函数内重新 createClient。
 */
export async function uploadPolicyFile(input: {
  supabase: SupabaseServerClient;
  user: User;
  file: File;
  reviewTaskId?: string | null;
}): Promise<PolicyFile> {
  let stage: PolicyFileUploadStage = "validate";

  if (!input.user?.id) {
    throw new PolicyFileServiceError(
      "FILE_UNAUTHENTICATED",
      "当前没有有效登录会话",
      401,
      { stage },
    );
  }

  const { supabase } = input;
  const file = input.file;

  let meta;
  try {
    meta = validatePolicyFileMeta({
      filename: file.name,
      browserMime: file.type,
      sizeBytes: file.size,
    });
  } catch (error: unknown) {
    if (error instanceof PolicyFileValidationError) {
      throw mapValidationError(error);
    }
    throw new PolicyFileServiceError("FILE_UNKNOWN_ERROR", "文件校验失败", 400, {
      stage,
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  try {
    validatePolicyFileBytes(bytes, meta);
  } catch (error: unknown) {
    if (error instanceof PolicyFileValidationError) {
      throw mapValidationError(error);
    }
    throw new PolicyFileServiceError(
      "FILE_SIGNATURE_INVALID",
      "文件内容校验失败",
      400,
      { stage },
    );
  }

  const sha256 = sha256FileBytes(bytes);
  const reviewTaskId =
    input.reviewTaskId && input.reviewTaskId.trim().length > 0
      ? input.reviewTaskId.trim()
      : null;

  stage = "register_metadata";
  const { data: registered, error: registerError } = await supabase.rpc(
    "register_policy_file",
    {
      p_original_filename: meta.originalFilename,
      p_mime_type: meta.mimeType,
      p_file_extension: meta.extension,
      p_size_bytes: meta.sizeBytes,
      p_sha256: sha256,
      p_review_task_id: reviewTaskId,
    },
  );

  const registration = firstRpcRow(registered) as RegisterRow | null;
  if (registerError || !registration?.file_id || !registration.object_path) {
    const rpcCode = registerError?.code;
    logUpload({
      stage,
      status: "failed",
      code: "FILE_REGISTER_FAILED",
      rpcCode,
    });
    const message = registerError?.message?.toLowerCase() ?? "";
    if (message.includes("review task") || registerError?.code === "P0002") {
      throw new PolicyFileServiceError(
        "FILE_REVIEW_TASK_NOT_FOUND",
        "关联的审查任务不存在或无权访问",
        404,
        { stage, rpcCode },
      );
    }
    if (registerError?.code === "42501") {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
        { stage, rpcCode },
      );
    }
    throw new PolicyFileServiceError(
      "FILE_REGISTER_FAILED",
      "文件登记失败，请稍后重试",
      502,
      { stage, rpcCode },
    );
  }

  stage = "upload_storage";
  const { error: uploadError } = await supabase.storage
    .from(POLICY_FILE_BUCKET)
    .upload(registration.object_path, bytes, {
      contentType: meta.mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (uploadError) {
    await supabase.rpc("mark_policy_file_failed", {
      p_file_id: registration.file_id,
      p_safe_error_code: "FILE_UPLOAD_FAILED",
    });

    const normalized = uploadError.message.toLowerCase();
    const storageStatus =
      "statusCode" in uploadError
        ? String((uploadError as { statusCode?: string }).statusCode ?? "")
        : undefined;

    logUpload({
      stage,
      status: "failed",
      code: "FILE_UPLOAD_FAILED",
      rpcCode: storageStatus,
    });

    if (
      normalized.includes("bucket") ||
      normalized.includes("not found") ||
      normalized.includes("does not exist")
    ) {
      throw new PolicyFileServiceError(
        "FILE_BUCKET_MISSING",
        "文件存储尚未配置，请先执行数据库迁移",
        503,
        { stage },
      );
    }

    throw new PolicyFileServiceError(
      "FILE_UPLOAD_FAILED",
      "文件上传失败，请稍后重试",
      502,
      { stage },
    );
  }

  stage = "mark_uploaded";
  const { data: markedRows, error: markError } = await supabase.rpc(
    "mark_policy_file_uploaded",
    {
      p_file_id: registration.file_id,
    },
  );

  if (markError) {
    const cleanupStatus = await rollbackUploadedObject({
      supabase,
      fileId: registration.file_id,
      objectPath: registration.object_path,
    });

    logUpload({
      stage,
      status: "failed",
      code: "FILE_METADATA_UPDATE_FAILED",
      rpcCode: markError.code,
      cleanupStatus,
    });

    if (markError.code === "42501") {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
        { stage, rpcCode: markError.code },
      );
    }

    if (cleanupStatus === "failed") {
      throw new PolicyFileServiceError(
        "FILE_ROLLBACK_FAILED",
        "文件已上传，但文件状态更新失败",
        502,
        { stage, rpcCode: markError.code },
      );
    }

    throw new PolicyFileServiceError(
      "FILE_METADATA_UPDATE_FAILED",
      "文件已上传，但文件状态更新失败",
      502,
      { stage, rpcCode: markError.code },
    );
  }

  const markedRow = firstRpcRow(markedRows);
  if (markedRow) {
    const mappedFromRpc = tryMapPolicyFileRow(markedRow);
    if (mappedFromRpc) {
      stage = "complete";
      logUpload({ stage, status: "ok" });
      return mappedFromRpc;
    }
  }

  // RPC 未返回可用行时，兜底安全查询（仍不得 select *）
  stage = "read_metadata";
  const { data: row, error: fetchError } = await supabase
    .from("policy_files")
    .select(SAFE_POLICY_FILE_SELECT)
    .eq("id", registration.file_id)
    .maybeSingle();

  if (fetchError) {
    logUpload({
      stage,
      status: "failed",
      code: "FILE_METADATA_READ_FAILED",
      rpcCode: fetchError.code,
    });
    throw new PolicyFileServiceError(
      "FILE_METADATA_READ_FAILED",
      "文件状态已更新，但文件信息读取失败",
      502,
      { stage, rpcCode: fetchError.code },
    );
  }

  if (!row) {
    logUpload({
      stage,
      status: "failed",
      code: "FILE_METADATA_READ_FAILED",
    });
    throw new PolicyFileServiceError(
      "FILE_METADATA_READ_FAILED",
      "文件状态已更新，但文件信息读取失败",
      502,
      { stage },
    );
  }

  const mapped = tryMapPolicyFileRow(row);
  if (!mapped) {
    logUpload({
      stage,
      status: "failed",
      code: "FILE_METADATA_READ_FAILED",
    });
    throw new PolicyFileServiceError(
      "FILE_METADATA_READ_FAILED",
      "文件状态已更新，但文件信息读取失败",
      502,
      { stage },
    );
  }

  stage = "complete";
  logUpload({ stage, status: "ok" });
  return mapped;
}
