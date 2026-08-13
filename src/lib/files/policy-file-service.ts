import "server-only";

import type { User } from "@supabase/supabase-js";
import { logAuthorizationCheck } from "@/lib/auth/authorization-log";
import {
  POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
  POLICY_FILE_LIST_UNAVAILABLE_MESSAGE,
  POLICY_FILE_QUERY_NAMES,
} from "@/lib/files/policy-file-query-names";
import { logPolicyFileRead } from "@/lib/files/policy-file-read-log";
import {
  tryMapPolicyFileRow,
  PolicyFileServiceError,
} from "@/lib/files/upload-policy-file";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import type { createClient } from "@/lib/supabase/server";
import type { PolicyFile } from "@/types/policy-file";
import { POLICY_FILE_BUCKET } from "@/types/policy-file";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type PolicyFileAuth = {
  supabase: SupabaseServerClient;
  user: User;
};

type PolicyFileFullRow = {
  id: string;
  original_filename: string;
  mime_type: string;
  file_extension: string;
  size_bytes: number;
  upload_status: string;
  parse_status: string;
  review_task_id: string | null;
  created_at: string;
  updated_at?: string;
  object_path: string;
  bucket_id: string;
  deleted_at: string | null;
};

const LIST_SELECT =
  "id, review_task_id, original_filename, mime_type, file_extension, size_bytes, upload_status, parse_status, created_at, updated_at";

const DOWNLOAD_METADATA_SELECT =
  "id, user_id, original_filename, object_path, mime_type, upload_status, deleted_at";

const DELETE_METADATA_SELECT =
  "id, user_id, object_path, upload_status, parse_status, deleted_at";

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

function isPolicyFilePermissionDenied(error: {
  code?: string;
  message?: string;
}): boolean {
  const normalized = (error.message ?? "").toLowerCase();
  return (
    error.code === "42501" ||
    normalized.includes("permission") ||
    normalized.includes("row-level security")
  );
}

function throwListDataUnavailable(
  queryName: typeof POLICY_FILE_QUERY_NAMES.LIST,
  startedAt: number,
): never {
  logPolicyFileRead({
    queryName,
    status: "data-unavailable",
    durationMs: elapsedMs(startedAt),
    errorCode: "FILE_LIST_DATA_UNAVAILABLE",
  });
  throw new PolicyFileServiceError(
    "FILE_LIST_DATA_UNAVAILABLE",
    POLICY_FILE_LIST_UNAVAILABLE_MESSAGE,
    503,
  );
}

function throwFileDataUnavailable(
  queryName: Exclude<
    (typeof POLICY_FILE_QUERY_NAMES)[keyof typeof POLICY_FILE_QUERY_NAMES],
    typeof POLICY_FILE_QUERY_NAMES.LIST
  >,
  startedAt: number,
): never {
  logPolicyFileRead({
    queryName,
    status: "data-unavailable",
    durationMs: elapsedMs(startedAt),
    errorCode: "FILE_DATA_UNAVAILABLE",
  });
  throw new PolicyFileServiceError(
    "FILE_DATA_UNAVAILABLE",
    POLICY_FILE_DATA_UNAVAILABLE_MESSAGE,
    503,
  );
}

/**
 * 文件服务不得自行 createClient / getUser。
 * 认证仅在 Route Handler 执行一次，并传入同一 supabase 实例。
 */
export async function listPolicyFiles(
  auth: PolicyFileAuth,
  input?: {
    reviewTaskId?: string | null;
  },
): Promise<PolicyFile[]> {
  const { supabase, user } = auth;
  const startedAt = performance.now();

  let result;
  try {
    result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.LIST,
      query: (signal) => {
        let query = supabase
          .from("policy_files")
          .select(LIST_SELECT)
          .eq("user_id", user.id)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(100)
          .retry(false)
          .abortSignal(signal);

        if (input?.reviewTaskId) {
          query = query.eq("review_task_id", input.reviewTaskId);
        }

        return query;
      },
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      throwListDataUnavailable(POLICY_FILE_QUERY_NAMES.LIST, startedAt);
    }
    throw error;
  }

  if (result.error) {
    if (isPolicyFilePermissionDenied(result.error)) {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throwListDataUnavailable(POLICY_FILE_QUERY_NAMES.LIST, startedAt);
  }

  logPolicyFileRead({
    queryName: POLICY_FILE_QUERY_NAMES.LIST,
    status: "success",
    durationMs: elapsedMs(startedAt),
  });

  return (result.data ?? [])
    .map((row) => tryMapPolicyFileRow(row))
    .filter((row): row is PolicyFile => row !== null);
}

export async function downloadPolicyFileBytes(
  auth: PolicyFileAuth,
  fileId: string,
): Promise<{
  bytes: Uint8Array;
  mimeType: string;
  originalFilename: string;
  sizeBytes: number;
}> {
  const { supabase, user } = auth;
  const startedAt = performance.now();

  let result;
  try {
    result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
      query: (signal) =>
        supabase
          .from("policy_files")
          .select(DOWNLOAD_METADATA_SELECT)
          .eq("id", fileId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      throwFileDataUnavailable(
        POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
        startedAt,
      );
    }
    throw error;
  }

  if (result.error) {
    if (isPolicyFilePermissionDenied(result.error)) {
      logAuthorizationCheck({ resource: "file", allowed: false });
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throwFileDataUnavailable(
      POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
      startedAt,
    );
  }

  if (!result.data) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
      status: "not-found",
      durationMs: elapsedMs(startedAt),
      errorCode: "FILE_NOT_FOUND",
    });
    logAuthorizationCheck({ resource: "file", allowed: false });
    throw new PolicyFileServiceError("FILE_NOT_FOUND", "文件不存在", 404);
  }

  const row = result.data as PolicyFileFullRow & {
    mime_type: string;
    user_id: string;
  };
  if (row.user_id !== user.id) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
      status: "not-found",
      durationMs: elapsedMs(startedAt),
      errorCode: "FILE_NOT_FOUND",
    });
    logAuthorizationCheck({ resource: "file", allowed: false });
    throw new PolicyFileServiceError("FILE_NOT_FOUND", "文件不存在", 404);
  }

  logPolicyFileRead({
    queryName: POLICY_FILE_QUERY_NAMES.DOWNLOAD_METADATA,
    status: "success",
    durationMs: elapsedMs(startedAt),
  });
  logAuthorizationCheck({ resource: "file", allowed: true });

  if (row.deleted_at || row.upload_status !== "uploaded") {
    throw new PolicyFileServiceError(
      "FILE_NOT_READY",
      "文件尚未就绪，无法下载",
      409,
    );
  }

  if (!row.original_filename?.trim()) {
    throw new PolicyFileServiceError(
      "FILE_DOWNLOAD_NAME_INVALID",
      "下载文件名无效",
      502,
    );
  }

  const { data: blob, error: downloadError } = await supabase.storage
    .from(POLICY_FILE_BUCKET)
    .download(row.object_path);

  if (downloadError || !blob) {
    const normalized = (downloadError?.message ?? "").toLowerCase();
    if (
      normalized.includes("permission") ||
      normalized.includes("denied") ||
      normalized.includes("unauthorized") ||
      normalized.includes("row-level security")
    ) {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throw new PolicyFileServiceError(
      "FILE_DOWNLOAD_FAILED",
      "文件下载失败，请稍后重试",
      502,
    );
  }

  const buffer = new Uint8Array(await blob.arrayBuffer());
  return {
    bytes: buffer,
    mimeType: row.mime_type || "application/octet-stream",
    originalFilename: row.original_filename,
    sizeBytes: buffer.byteLength,
  };
}

export async function deletePolicyFile(
  auth: PolicyFileAuth,
  fileId: string,
): Promise<void> {
  const { supabase, user } = auth;
  const startedAt = performance.now();

  let result;
  try {
    result = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
      query: (signal) =>
        supabase
          .from("policy_files")
          .select(DELETE_METADATA_SELECT)
          .eq("id", fileId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      throwFileDataUnavailable(
        POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
        startedAt,
      );
    }
    throw error;
  }

  if (result.error) {
    if (isPolicyFilePermissionDenied(result.error)) {
      logAuthorizationCheck({ resource: "file", allowed: false });
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throwFileDataUnavailable(
      POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
      startedAt,
    );
  }

  // 不可见（含他用户因 RLS 不可见）统一视为不存在，避免泄露资源归属
  if (!result.data) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
      status: "not-found",
      durationMs: elapsedMs(startedAt),
      errorCode: "FILE_NOT_FOUND",
    });
    logAuthorizationCheck({ resource: "file", allowed: false });
    throw new PolicyFileServiceError("FILE_NOT_FOUND", "文件不存在", 404);
  }

  const row = result.data as PolicyFileFullRow & { user_id: string };
  if (row.user_id !== user.id) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
      status: "not-found",
      durationMs: elapsedMs(startedAt),
      errorCode: "FILE_NOT_FOUND",
    });
    logAuthorizationCheck({ resource: "file", allowed: false });
    throw new PolicyFileServiceError("FILE_NOT_FOUND", "文件不存在", 404);
  }

  logPolicyFileRead({
    queryName: POLICY_FILE_QUERY_NAMES.DELETE_METADATA,
    status: "success",
    durationMs: elapsedMs(startedAt),
  });
  logAuthorizationCheck({ resource: "file", allowed: true });

  // 本人已软删除：幂等成功
  if (row.deleted_at) {
    return;
  }

  if (row.parse_status === "pending") {
    throw new PolicyFileServiceError(
      "FILE_PERMISSION_DENIED",
      "文件正在处理中，暂不可删除",
      409,
    );
  }

  if (row.upload_status === "uploaded" || row.upload_status === "pending") {
    const { error: storageError } = await supabase.storage
      .from(POLICY_FILE_BUCKET)
      .remove([row.object_path]);

    if (storageError) {
      const normalized = storageError.message.toLowerCase();
      const missing =
        normalized.includes("not found") ||
        normalized.includes("does not exist") ||
        normalized.includes("404");
      if (!missing) {
        if (
          normalized.includes("permission") ||
          normalized.includes("denied") ||
          normalized.includes("unauthorized")
        ) {
          throw new PolicyFileServiceError(
            "FILE_PERMISSION_DENIED",
            "当前账号没有该文件操作权限",
            403,
          );
        }
        throw new PolicyFileServiceError(
          "FILE_DELETE_FAILED",
          "文件删除失败，请稍后重试",
          502,
        );
      }
    }
  }

  const { error: softError } = await supabase.rpc("soft_delete_policy_file", {
    p_file_id: fileId,
  });

  if (softError) {
    if (softError.code === "42501") {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throw new PolicyFileServiceError(
      "FILE_DELETE_FAILED",
      "文件删除失败，请稍后重试",
      502,
    );
  }
}

export async function linkPolicyFileToReview(
  auth: PolicyFileAuth,
  input: {
    fileId: string;
    reviewTaskId: string;
  },
): Promise<PolicyFile> {
  const { supabase } = auth;

  const { error } = await supabase.rpc("link_policy_file_to_review_task", {
    p_file_id: input.fileId,
    p_review_task_id: input.reviewTaskId,
  });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes("review task") || error.code === "P0002") {
      throw new PolicyFileServiceError(
        "FILE_REVIEW_TASK_NOT_FOUND",
        "关联的审查任务不存在或无权访问",
        404,
      );
    }
    if (message.includes("permission") || error.code === "42501") {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throw new PolicyFileServiceError(
      "FILE_METADATA_UPDATE_FAILED",
      "文件关联失败，请稍后重试",
      502,
    );
  }

  const metadataStarted = performance.now();
  let fetchResult;
  try {
    fetchResult = await executeReadOnlySupabaseQuery({
      queryName: POLICY_FILE_QUERY_NAMES.REVIEW_LINK_METADATA,
      query: (signal) =>
        supabase
          .from("policy_files")
          .select(LIST_SELECT)
          .eq("id", input.fileId)
          .retry(false)
          .abortSignal(signal)
          .maybeSingle(),
    });
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      throwFileDataUnavailable(
        POLICY_FILE_QUERY_NAMES.REVIEW_LINK_METADATA,
        metadataStarted,
      );
    }
    throw error;
  }

  if (fetchResult.error) {
    if (isPolicyFilePermissionDenied(fetchResult.error)) {
      throw new PolicyFileServiceError(
        "FILE_PERMISSION_DENIED",
        "当前账号没有该文件操作权限",
        403,
      );
    }
    throwFileDataUnavailable(
      POLICY_FILE_QUERY_NAMES.REVIEW_LINK_METADATA,
      metadataStarted,
    );
  }

  if (!fetchResult.data) {
    logPolicyFileRead({
      queryName: POLICY_FILE_QUERY_NAMES.REVIEW_LINK_METADATA,
      status: "not-found",
      durationMs: elapsedMs(metadataStarted),
      errorCode: "FILE_NOT_FOUND",
    });
    throw new PolicyFileServiceError("FILE_NOT_FOUND", "文件不存在", 404);
  }

  logPolicyFileRead({
    queryName: POLICY_FILE_QUERY_NAMES.REVIEW_LINK_METADATA,
    status: "success",
    durationMs: elapsedMs(metadataStarted),
  });

  const mapped = tryMapPolicyFileRow(fetchResult.data);
  if (!mapped) {
    throw new PolicyFileServiceError(
      "FILE_METADATA_READ_FAILED",
      "文件状态已更新，但文件信息读取失败",
      502,
    );
  }

  return mapped;
}
