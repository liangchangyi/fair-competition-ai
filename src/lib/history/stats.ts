import type { HistoryRecord, HistoryStat } from "@/types/history";

export function buildHistoryStats(
  records: readonly HistoryRecord[],
): HistoryStat[] {
  const highRiskCount = records.filter(
    (record) => record.overallRisk === "较高",
  ).length;

  const needsInfoCount = records.filter(
    (record) =>
      record.status === "待补充资料" || record.missingFactCount > 0,
  ).length;

  const completedCount = records.filter(
    (record) => record.status === "已完成",
  ).length;

  return [
    {
      id: "all",
      label: "全部任务",
      count: records.length,
      description: "当前登录用户的审查任务总量",
    },
    {
      id: "high-risk",
      label: "高风险任务",
      count: highRiskCount,
      description: "综合风险评级为较高的任务",
    },
    {
      id: "missing",
      label: "待补充资料",
      count: needsInfoCount,
      description: "状态为待补充资料，或仍需补充事实的任务",
    },
    {
      id: "done",
      label: "已完成任务",
      count: completedCount,
      description: "已完成初步审查流程的任务",
    },
  ];
}
