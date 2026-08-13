import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReviewWorkspace } from "@/components/review/review-workspace";
import { AUTH_SESSION_UNAVAILABLE_MESSAGE } from "@/lib/auth/require-authenticated-user";
import { getActiveReviewTask } from "@/lib/review/get-active-review-task";

export const metadata: Metadata = {
  title: "政策审查｜公平竞争审查AI",
  description:
    "基于知识库规范对政策措施进行初步公平竞争审查，不代替正式法律意见",
};

export default async function ReviewPage() {
  const active = await getActiveReviewTask();

  if (active.status === "unauthenticated") {
    redirect("/login");
  }

  return (
    <ReviewWorkspace
      initialActiveTask={active.status === "ok" ? active.task : null}
      initialActiveTaskLoadUnavailable={active.status === "data_unavailable"}
      initialAuthSessionUnavailable={
        active.status === "session_error"
          ? AUTH_SESSION_UNAVAILABLE_MESSAGE
          : null
      }
    />
  );
}
