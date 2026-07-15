import type { Metadata } from "next";
import { HistoryWorkspace } from "@/components/history/history-workspace";

export const metadata: Metadata = {
  title: "审查记录｜公平竞争审查AI",
  description: "查看历史政策审查任务和结果",
};

export default function HistoryPage() {
  return <HistoryWorkspace />;
}
