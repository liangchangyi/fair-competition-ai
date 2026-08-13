import Link from "next/link";
import {
  KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_ADMIN_REQUIRED_MESSAGE,
} from "@/lib/auth/knowledge-admin-query-names";

type KnowledgeAdminAccessPanelProps =
  | {
      mode: "forbidden";
      reloadHref?: never;
      message?: never;
    }
  | {
      mode: "unavailable";
      reloadHref: string;
      message?: string;
    };

export function KnowledgeAdminAccessPanel(
  props: KnowledgeAdminAccessPanelProps,
) {
  if (props.mode === "forbidden") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
        <div className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
          <h1 className="font-serif text-xl font-semibold tracking-wide text-accent">
            无访问权限
          </h1>
          <p className="mt-3 text-sm leading-7 text-foreground">
            {KNOWLEDGE_ADMIN_REQUIRED_MESSAGE}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm text-foreground hover:bg-white"
          >
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <div className="mx-auto w-full max-w-xl px-4 py-16 sm:px-6">
        <h1 className="font-serif text-xl font-semibold tracking-wide text-accent">
          权限检查暂不可用
        </h1>
        <p
          role="alert"
          className="mt-3 text-sm leading-7 text-[#7a3030]"
        >
          {props.message ?? KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE_MESSAGE}
        </p>
        <Link
          href={props.reloadHref}
          className="mt-6 inline-flex h-10 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-4 text-sm text-[#7a3030] hover:bg-[#f7f9fb]"
        >
          重新加载
        </Link>
      </div>
    </div>
  );
}
