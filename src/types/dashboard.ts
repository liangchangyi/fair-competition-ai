import type { HumanReviewStatus } from "@/types/human-review";
import type { OverallRisk } from "@/types/history";

export type DashboardActionItem = {
  taskId: string;
  taskCode: string;
  policyName: string;
  authority: string;
  overallRisk: OverallRisk;
  /** 数据库原始风险值，用于排序 */
  overallRiskRaw: string | null;
  humanReviewStatus: HumanReviewStatus;
  reviewedAtLabel: string;
  actionLabel: "去复核" | "继续处理";
};

export type ReviewDashboardCounts = {
  total: number;
  pending: number;
  needsRevision: number;
  highRisk: number;
  recentSevenDays: number;
};

export type ReviewDashboardSummary = ReviewDashboardCounts & {
  actionItems: DashboardActionItem[];
};

export type ReviewDashboardCountsResult =
  | { status: "unauthenticated" }
  | {
      status: "error";
      message: string;
      code: "DASHBOARD_SUMMARY_FAILED";
    }
  | {
      status: "ok";
      counts: ReviewDashboardCounts;
    };

export type ReviewDashboardActionItemsResult =
  | { status: "unauthenticated" }
  | {
      status: "error";
      message: string;
      code: "DASHBOARD_SUMMARY_FAILED";
    }
  | {
      status: "ok";
      actionItems: DashboardActionItem[];
    };

/** @deprecated 兼容旧汇总类型；新代码请分拆 counts / actionItems */
export type ReviewDashboardResult =
  | { status: "unauthenticated" }
  | {
      status: "error";
      message: string;
      code: "DASHBOARD_SUMMARY_FAILED";
    }
  | {
      status: "ok";
      summary: ReviewDashboardSummary;
    };
