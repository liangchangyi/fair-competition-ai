import Link from "next/link";
import { HumanReviewStatusBadge } from "@/components/history/human-review-status-badge";
import { RiskLevelBadge } from "@/components/history/risk-level-badge";
import type {
  DashboardActionItem,
  ReviewDashboardCounts,
} from "@/types/dashboard";

type StatCard = {
  label: string;
  value: number;
  href: string;
  description: string;
};

type ShellProps = {
  children: React.ReactNode;
};

export function ReviewDashboardShell({ children }: ShellProps) {
  return (
    <section
      aria-label="审查工作台"
      className="rounded-sm border border-border bg-surface px-4 py-5 sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-serif text-lg font-semibold tracking-wide text-accent">
            审查工作台
          </h2>
          <p className="mt-1 text-sm leading-7 text-muted">
            基于当前账号审查记录的概览统计与待办入口
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/review"
            className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            开始政策审查
          </Link>
          <Link
            href="/history"
            className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            查看全部记录
          </Link>
        </div>
      </div>
      {children}
    </section>
  );
}

type CountsProps = {
  counts: ReviewDashboardCounts;
};

export function ReviewDashboardStatCards({ counts }: CountsProps) {
  const cards: StatCard[] = [
    {
      label: "全部审查",
      value: counts.total,
      href: "/history",
      description: "查看全部审查记录",
    },
    {
      label: "待人工复核",
      value: counts.pending,
      href: "/history?reviewStatus=pending",
      description: "筛选待人工复核记录",
    },
    {
      label: "需要修改",
      value: counts.needsRevision,
      href: "/history?reviewStatus=needs_revision",
      description: "筛选需要修改的记录",
    },
    {
      label: "高风险记录",
      value: counts.highRisk,
      href: "/history?riskLevel=high",
      description: "筛选高风险记录",
    },
    {
      label: "最近7天新增",
      value: counts.recentSevenDays,
      href: "/history?range=7d",
      description: "筛选最近7天新增记录",
    },
  ];

  return (
    <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((card) => (
        <li key={card.label}>
          <Link
            href={card.href}
            className="block h-full rounded-sm border border-border bg-background px-4 py-4 transition-colors hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label={`${card.label}：${card.value}。${card.description}`}
          >
            <p className="text-xs font-medium tracking-wide text-muted">
              {card.label}
            </p>
            <p className="mt-3 font-serif text-3xl font-semibold tabular-nums text-foreground">
              {card.value}
            </p>
            <p className="mt-2 text-xs text-accent">查看列表 →</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type ActionItemsProps = {
  actionItems: readonly DashboardActionItem[];
};

export function ReviewDashboardActionItems({
  actionItems,
}: ActionItemsProps) {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        需要处理
      </h3>

      {actionItems.length === 0 ? (
        <div className="mt-3 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-center">
          <p className="text-sm text-muted">当前没有需要处理的审查记录</p>
          <Link
            href="/review"
            className="mt-4 inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            开始新的政策审查
          </Link>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {actionItems.map((item) => (
            <li
              key={item.taskId}
              className="rounded-sm border border-border bg-background px-4 py-3"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <p className="truncate text-sm font-medium text-foreground">
                    {item.policyName}
                  </p>
                  <p className="text-xs text-muted">
                    发文机关：{item.authority}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskLevelBadge risk={item.overallRisk} />
                    <HumanReviewStatusBadge status={item.humanReviewStatus} />
                    <span className="text-xs text-muted">
                      审查时间：{item.reviewedAtLabel}
                    </span>
                  </div>
                </div>
                <Link
                  href={`/history/${item.taskId}`}
                  className={
                    item.humanReviewStatus === "pending"
                      ? "inline-flex h-9 shrink-0 items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      : "inline-flex h-9 shrink-0 items-center justify-center rounded-sm border border-border bg-surface px-3 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  }
                >
                  {item.actionLabel}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ReviewDashboardActionItemsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="待办加载中"
      className="mt-6 border-t border-border pt-5"
    >
      <div className="h-4 w-20 animate-pulse rounded-sm bg-[#e8eef5]" />
      <div className="mt-3 space-y-2">
        <div className="h-16 animate-pulse rounded-sm bg-[#e8eef5]" />
        <div className="h-16 animate-pulse rounded-sm bg-[#e8eef5]" />
      </div>
    </div>
  );
}

export function ReviewDashboardActionItemsError() {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold tracking-wide text-foreground">
        需要处理
      </h3>
      <p role="status" className="mt-3 text-sm text-muted">
        待办列表暂时无法加载，统计卡片仍可使用。
      </p>
    </div>
  );
}

type ErrorProps = {
  message: string;
  code: string;
};

export function ReviewDashboardError({ message, code }: ErrorProps) {
  return (
    <section
      aria-label="审查工作台"
      className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-5 sm:px-5"
    >
      <h2 className="font-serif text-lg font-semibold tracking-wide text-[#7a3030]">
        审查工作台
      </h2>
      <p role="alert" className="mt-2 text-sm text-[#7a3030]">
        {message}
      </p>
      <p className="mt-1 text-xs text-[#7a3030]">安全错误代码：{code}</p>
      <Link
        href="/"
        className="mt-4 inline-flex h-9 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-sm text-[#7a3030] hover:bg-[#f7f9fb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        重新加载
      </Link>
    </section>
  );
}
