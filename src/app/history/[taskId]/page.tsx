import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HistoryDetailErrorPanel } from "@/components/history/history-detail-error-panel";
import { HistoryDetailWorkspace } from "@/components/history/history-detail-workspace";
import { getCurrentUserReviewHistoryDetail } from "@/lib/history/queries";

export const metadata: Metadata = {
  title: "审查记录详情｜公平竞争审查AI",
  description: "查看政策审查结果并完成人工复核",
};

type PageProps = {
  params: Promise<{ taskId: string }>;
};

export default async function HistoryDetailPage({ params }: PageProps) {
  const { taskId } = await params;
  const detail = await getCurrentUserReviewHistoryDetail(taskId);

  if (detail.status === "unauthenticated") {
    redirect("/login");
  }

  if (detail.status === "not_found") {
    return (
      <HistoryDetailErrorPanel
        message="未找到该审查记录，或当前账号无权访问。"
        retryable={false}
      />
    );
  }

  if (detail.status === "error") {
    return (
      <HistoryDetailErrorPanel
        message={detail.message}
        retryable={detail.retryable}
      />
    );
  }

  return (
    <HistoryDetailWorkspace
      record={detail.record}
      answer={detail.answer}
      sources={detail.sources}
      initialEvents={detail.humanReviewEvents}
    />
  );
}
