import Link from "next/link";
import { ReviewDashboardSection } from "@/components/dashboard/review-dashboard-section";

export const dynamic = "force-dynamic";

const principles = [
  {
    title: "依据可追溯",
    description: "审查意见应能对应到具体规范、案例或规则条款。",
  },
  {
    title: "规范层级明确",
    description: "区分法律、行政法规、规章与政策文件的效力层次。",
  },
  {
    title: "结论保持审慎",
    description: "输出初步判断与提示，不替代正式审查结论。",
  },
] as const;

export default function Home() {
  return (
    <div className="relative flex min-h-full flex-1 flex-col overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#e8eef5_0%,_transparent_55%),linear-gradient(180deg,_#f7f9fb_0%,_#eef2f6_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(to_right,var(--line)_1px,transparent_1px),linear-gradient(to_bottom,var(--line)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
      />

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10 sm:px-10 sm:py-12">
        <section className="flex flex-col items-start gap-8 sm:gap-10">
          <div className="flex flex-col gap-5">
            <h1 className="font-serif text-4xl font-bold tracking-wide text-accent sm:text-5xl md:text-6xl">
              公平竞争审查AI
            </h1>
            <p className="max-w-2xl text-base leading-8 text-muted sm:text-lg sm:leading-9">
              基于现行规范、官方案例和专业规则库的政策措施初步审查工具
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <Link
              href="/chat"
              className="inline-flex h-12 min-w-[9.5rem] items-center justify-center rounded-sm border border-border bg-surface px-7 text-base font-medium text-accent transition-colors duration-200 hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              知识问答
            </Link>
            <Link
              href="/review"
              className="inline-flex h-12 min-w-[9.5rem] items-center justify-center rounded-sm border border-border bg-surface px-7 text-base font-medium text-accent transition-colors duration-200 hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              政策审查
            </Link>
          </div>
        </section>

        <div className="mt-10 sm:mt-12">
          <ReviewDashboardSection />
        </div>

        <section
          aria-label="产品原则"
          className="mt-12 border-t border-border pt-10 sm:mt-14"
        >
          <ul className="grid gap-8 sm:grid-cols-3 sm:gap-10">
            {principles.map((item) => (
              <li key={item.title} className="flex flex-col gap-2">
                <h2 className="text-base font-semibold tracking-wide text-foreground">
                  {item.title}
                </h2>
                <p className="text-sm leading-7 text-muted">{item.description}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
