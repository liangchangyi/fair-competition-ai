"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { signOutAction } from "@/app/login/actions";
import { isNavItemActive, NAV_ITEMS } from "./nav-items";

type SidebarProps = {
  userEmail: string | null;
  authSessionUnavailable?: boolean;
};

export function Sidebar({
  userEmail,
  authSessionUnavailable = false,
}: SidebarProps) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const signOutLockRef = useRef(false);

  useEffect(() => {
    if (!pending) {
      signOutLockRef.current = false;
    }
  }, [pending]);

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-surface md:sticky md:top-0 md:h-dvh md:w-56 md:border-b-0 md:border-r md:overflow-y-auto">
      <div className="border-b border-border px-5 py-5">
        <p className="font-serif text-base font-semibold tracking-wide text-accent">
          公平竞争审查AI
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">研究辅助系统</p>
      </div>

      <nav
        aria-label="主导航"
        className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:overflow-visible md:px-3 md:py-4"
      >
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

      <div className="border-t border-border px-4 py-4">
        {userEmail ? (
          <div className="space-y-3">
            <p
              className="truncate text-xs leading-5 text-muted"
              title={userEmail}
            >
              {userEmail}
            </p>
            <button
              type="button"
              disabled={pending}
              aria-busy={pending}
              onClick={() => {
                if (pending || signOutLockRef.current) {
                  return;
                }
                signOutLockRef.current = true;
                startTransition(() => {
                  void signOutAction();
                });
              }}
              className="inline-flex h-9 w-full items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-foreground hover:bg-[#e8eef5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? "退出中…" : "退出登录"}
            </button>
          </div>
        ) : authSessionUnavailable ? (
          <p className="text-xs leading-5 text-muted">
            认证服务暂时不可用，请稍后重试。
          </p>
        ) : (
          <Link
            href="/login"
            className="inline-flex h-9 w-full items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            登录
          </Link>
        )}
      </div>
    </aside>
  );
}
