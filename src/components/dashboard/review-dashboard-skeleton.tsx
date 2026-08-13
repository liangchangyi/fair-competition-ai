import Link from "next/link";
import { ReviewDashboardShell } from "@/components/dashboard/review-dashboard-panel";
import { ReviewDashboardActionItemsSkeleton } from "@/components/dashboard/review-dashboard-panel";

const cards = [
  { label: "全部审查" },
  { label: "待人工复核" },
  { label: "需要修改" },
  { label: "高风险记录" },
  { label: "最近7天新增" },
] as const;

export function ReviewDashboardStatCardsSkeleton() {
  return (
    <ul
      aria-busy="true"
      aria-label="统计卡片加载中"
      className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
    >
      {cards.map((card) => (
        <li
          key={card.label}
          className="rounded-sm border border-border bg-background px-4 py-4"
        >
          <p className="text-xs text-muted">{card.label}</p>
          <p className="mt-3 h-8 w-12 animate-pulse rounded-sm bg-[#e8eef5]" />
        </li>
      ))}
    </ul>
  );
}

/** 登录校验期间：展示外壳 + 统计/待办骨架，不阻塞首页其余区域 */
export function ReviewDashboardGateSkeleton() {
  return (
    <ReviewDashboardShell>
      <ReviewDashboardStatCardsSkeleton />
      <ReviewDashboardActionItemsSkeleton />
    </ReviewDashboardShell>
  );
}

/** @deprecated 使用 ReviewDashboardGateSkeleton */
export function ReviewDashboardSkeleton() {
  return <ReviewDashboardGateSkeleton />;
}

export function ReviewDashboardLoginPrompt() {
  return (
    <section
      aria-label="审查工作台"
      className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 sm:px-5"
    >
      <h2 className="font-serif text-lg font-semibold tracking-wide text-accent">
        审查工作台
      </h2>
      <p className="mt-2 text-sm leading-7 text-muted">
        登录后可查看审查概览、待人工复核事项和快捷入口。
      </p>
      <Link
        href="/login"
        className="mt-4 inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        登录后查看
      </Link>
    </section>
  );
}
