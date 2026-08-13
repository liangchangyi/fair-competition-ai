import "server-only";

import type { AuthenticatedUserContext } from "@/lib/auth/require-authenticated-user";

export type ReconcileStaleReviewTasksResult = {
  recoveredCount: number;
  ok: boolean;
};

function logStaleReconciliation(input: {
  status: "ok" | "failed";
  recoveredCount: number;
}): void {
  console.log(
    [
      "operation=review-stale-reconciliation",
      `status=${input.status}`,
      `recoveredCount=${input.recoveredCount}`,
    ].join(" "),
  );
}

/**
 * 将当前用户超过阈值的孤立 pending/processing 审查任务标记为 failed。
 * RPC 失败时静默返回 0，不阻断历史列表或新审查流程。
 */
export async function reconcileStaleReviewTasks(
  supabase: AuthenticatedUserContext["supabase"],
): Promise<ReconcileStaleReviewTasksResult> {
  try {
    const { data, error } = await supabase.rpc("fail_stale_review_tasks");

    if (error) {
      logStaleReconciliation({ status: "failed", recoveredCount: 0 });
      return { recoveredCount: 0, ok: false };
    }

    const recoveredCount =
      typeof data === "number" && Number.isFinite(data) ? data : 0;
    logStaleReconciliation({ status: "ok", recoveredCount });
    return { recoveredCount, ok: true };
  } catch {
    logStaleReconciliation({ status: "failed", recoveredCount: 0 });
    return { recoveredCount: 0, ok: false };
  }
}
