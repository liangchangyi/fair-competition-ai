"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isNavItemActive, NAV_ITEMS } from "./nav-items";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-surface md:sticky md:top-0 md:h-dvh md:w-56 md:border-b-0 md:border-r md:overflow-y-auto">
      <div className="border-b border-border px-5 py-5">
        <p className="font-serif text-base font-semibold tracking-wide text-accent">
          公平竞争审查AI
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">研究辅助系统</p>
      </div>

      <nav aria-label="主导航" className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-col md:overflow-visible md:px-3 md:py-4">
        {NAV_ITEMS.map((item) => {
          const active = isNavItemActive(pathname, item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={[
                "whitespace-nowrap rounded-sm px-3 py-2.5 text-sm transition-colors duration-150",
                active
                  ? "bg-accent text-white"
                  : "text-foreground hover:bg-[#e8eef5]",
              ].join(" ")}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
