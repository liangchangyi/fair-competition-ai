import type { HistoryRecord, HistoryStat } from "@/types/history";

/**
 * 仅作早期 UI 参考。真实 `/history` 页面不得回退到本文件中的列表数据。
 */
export const HISTORY_PAGE_HINT =
  "当前审查记录来自Supabase数据库，仅显示当前登录用户的数据。";

export const HISTORY_DETAIL_DISCLAIMER =
  "详情内容来自当前登录用户的数据库记录；草稿任务尚未执行AI分析。";

/** @deprecated 统计应由真实任务动态计算，勿在页面中直接使用。 */
export const HISTORY_STATS: readonly HistoryStat[] = [
  {
    id: "all",
    label: "全部任务",
    count: 0,
    description: "当前登录用户的审查任务总量",
  },
  {
    id: "high-risk",
    label: "高风险任务",
    count: 0,
    description: "综合风险评级为较高的任务",
  },
  {
    id: "missing",
    label: "待补充资料",
    count: 0,
    description: "状态为待补充资料，或仍需补充事实的任务",
  },
  {
    id: "done",
    label: "已完成任务",
    count: 0,
    description: "已完成初步审查流程的任务",
  },
] as const;

/** @deprecated 仅保留类型兼容的空参考列表，页面不得读取。 */
export const DEMO_HISTORY_RECORDS: readonly HistoryRecord[] = [];
