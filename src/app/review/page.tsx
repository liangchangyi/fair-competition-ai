import type { Metadata } from "next";
import { ReviewWorkspace } from "@/components/review/review-workspace";

export const metadata: Metadata = {
  title: "政策审查｜公平竞争审查AI",
  description: "粘贴政策措施文本，生成初步公平竞争风险分析",
};

export default function ReviewPage() {
  return <ReviewWorkspace />;
}
