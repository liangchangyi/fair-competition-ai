import { Suspense } from "react";
import {
  ReviewDashboardActionItems,
  ReviewDashboardActionItemsError,
  ReviewDashboardActionItemsSkeleton,
  ReviewDashboardError,
  ReviewDashboardShell,
  ReviewDashboardStatCards,
} from "@/components/dashboard/review-dashboard-panel";
import {
  ReviewDashboardGateSkeleton,
  ReviewDashboardLoginPrompt,
  ReviewDashboardStatCardsSkeleton,
} from "@/components/dashboard/review-dashboard-skeleton";
import {
  authenticateDashboardRequest,
  fetchReviewDashboardActionItems,
  fetchReviewDashboardCounts,
  type DashboardSupabaseClient,
} from "@/lib/dashboard/get-review-dashboard-summary";

async function ReviewDashboardCountsBlock({
  supabase,
}: {
  supabase: DashboardSupabaseClient;
}) {
  const result = await fetchReviewDashboardCounts(supabase);

  if (result.status === "error") {
    return (
      <ReviewDashboardError message={result.message} code={result.code} />
    );
  }

  if (result.status !== "ok") {
    return null;
  }

  return <ReviewDashboardStatCards counts={result.counts} />;
}

async function ReviewDashboardActionItemsBlock({
  supabase,
}: {
  supabase: DashboardSupabaseClient;
}) {
  const result = await fetchReviewDashboardActionItems(supabase);

  if (result.status === "error") {
    return <ReviewDashboardActionItemsError />;
  }

  if (result.status !== "ok") {
    return null;
  }

  return <ReviewDashboardActionItems actionItems={result.actionItems} />;
}

/**
 * 认证一次 → 立即渲染外壳 → 统计与待办并行流式加载。
 */
async function ReviewDashboardGate() {
  const { supabase, user, error: userError } =
    await authenticateDashboardRequest();

  if (userError || !user) {
    return <ReviewDashboardLoginPrompt />;
  }

  return (
    <ReviewDashboardShell>
      <Suspense fallback={<ReviewDashboardStatCardsSkeleton />}>
        <ReviewDashboardCountsBlock supabase={supabase} />
      </Suspense>
      <Suspense fallback={<ReviewDashboardActionItemsSkeleton />}>
        <ReviewDashboardActionItemsBlock supabase={supabase} />
      </Suspense>
    </ReviewDashboardShell>
  );
}

/** 服务端加载审查工作台；统计与待办分阶段展示，互不阻塞 */
export function ReviewDashboardSection() {
  return (
    <Suspense fallback={<ReviewDashboardGateSkeleton />}>
      <ReviewDashboardGate />
    </Suspense>
  );
}
