import { NextResponse } from "next/server";
import { MissingSupabaseEnvError } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { POLICY_FILE_BUCKET } from "@/types/policy-file";

type StorageCheckSuccess = {
  connected: true;
  provider: "Supabase Storage";
  bucket: typeof POLICY_FILE_BUCKET;
  visibility: "private";
  checkedAt: string;
};

type StorageCheckFailure = {
  connected: false;
  code:
    | "STORAGE_UNAUTHENTICATED"
    | "STORAGE_CONFIG_MISSING"
    | "STORAGE_BUCKET_MISSING"
    | "STORAGE_PERMISSION_DENIED"
    | "STORAGE_UNKNOWN_ERROR";
  message: string;
};

type StorageCheckResponse = StorageCheckSuccess | StorageCheckFailure;

function failure(
  code: StorageCheckFailure["code"],
  message: string,
  status: number,
): NextResponse<StorageCheckFailure> {
  console.error(`operation=storage-health-check code=${code} status=${status}`);
  return NextResponse.json({ connected: false, code, message }, { status });
}

export async function GET(): Promise<NextResponse<StorageCheckResponse>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return failure("STORAGE_UNAUTHENTICATED", "登录状态已失效，请重新登录", 401);
    }

    const { error } = await supabase.storage
      .from(POLICY_FILE_BUCKET)
      .list(user.id, { limit: 1, offset: 0 });

    if (error) {
      const normalized = error.message.toLowerCase();
      if (
        normalized.includes("bucket") ||
        normalized.includes("not found") ||
        normalized.includes("does not exist")
      ) {
        return failure(
          "STORAGE_BUCKET_MISSING",
          "文件存储Bucket不存在，请确认已执行010_policy_files_storage.sql",
          503,
        );
      }
      if (
        normalized.includes("permission") ||
        normalized.includes("denied") ||
        normalized.includes("row-level security") ||
        normalized.includes("unauthorized")
      ) {
        return failure(
          "STORAGE_PERMISSION_DENIED",
          "当前登录用户无权访问文件存储",
          403,
        );
      }
      return failure("STORAGE_UNKNOWN_ERROR", "文件存储检查失败", 500);
    }

    return NextResponse.json(
      {
        connected: true,
        provider: "Supabase Storage",
        bucket: POLICY_FILE_BUCKET,
        visibility: "private",
        checkedAt: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    if (error instanceof MissingSupabaseEnvError) {
      return failure(
        "STORAGE_CONFIG_MISSING",
        "Supabase环境变量未正确加载",
        500,
      );
    }
    return failure("STORAGE_UNKNOWN_ERROR", "文件存储检查失败", 500);
  }
}
