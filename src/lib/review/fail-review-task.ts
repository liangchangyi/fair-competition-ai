import "server-only";

import type { AuthenticatedUserContext } from "@/lib/auth/require-authenticated-user";
import type { PolicyReviewErrorCode } from "@/types/policy-review";

export async function failReviewTaskSafe(
  supabase: AuthenticatedUserContext["supabase"],
  taskId: string,
  errorCode: PolicyReviewErrorCode,
): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { error } = await supabase.rpc("fail_review_task", {
      p_task_id: taskId,
      p_error_code: errorCode,
    });
    if (!error) {
      return;
    }
  }
}
