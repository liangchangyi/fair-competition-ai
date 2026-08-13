"use client";

import { parseFilenameFromContentDisposition } from "@/lib/files/content-disposition";
import type { PolicyFileErrorCode } from "@/types/policy-file";

export class PolicyFileClientDownloadError extends Error {
  readonly code: PolicyFileErrorCode;

  constructor(code: PolicyFileErrorCode, message: string) {
    super(message);
    this.name = "PolicyFileClientDownloadError";
    this.code = code;
  }
}

type JsonErrorBody = {
  ok?: false;
  code?: string;
  message?: string;
};

/**
 * 通过 Next.js 代理接口下载文件为 Blob，并用原始文件名触发浏览器保存。
 * 不打开 Storage 签名 URL。
 */
export async function downloadPolicyFileViaApi(input: {
  fileId: string;
  fallbackFilename: string;
}): Promise<void> {
  const response = await fetch(`/api/files/policy/${input.fileId}/download`, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";

  if (!response.ok || contentType.includes("application/json")) {
    let body: JsonErrorBody = {};
    try {
      body = (await response.json()) as JsonErrorBody;
    } catch {
      body = {};
    }

    const code =
      typeof body.code === "string" && body.code.length > 0
        ? (body.code as PolicyFileErrorCode)
        : "FILE_DOWNLOAD_FAILED";
    const message =
      typeof body.message === "string" && body.message.length > 0
        ? body.message
        : "文件下载失败，请稍后重试";

    throw new PolicyFileClientDownloadError(code, message);
  }

  const blob = await response.blob();
  const headerName = parseFilenameFromContentDisposition(
    response.headers.get("content-disposition"),
  );
  const filename = headerName?.trim() || input.fallbackFilename;

  if (!filename) {
    throw new PolicyFileClientDownloadError(
      "FILE_DOWNLOAD_NAME_INVALID",
      "下载文件名无效",
    );
  }

  const blobUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function isPolicyFileClientDownloadError(
  error: unknown,
): error is PolicyFileClientDownloadError {
  return error instanceof PolicyFileClientDownloadError;
}
