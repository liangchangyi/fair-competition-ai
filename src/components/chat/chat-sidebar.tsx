import type { ChatSession } from "@/data/chat-demo";

type ChatSidebarProps = {
  sessions: readonly ChatSession[];
};

export function ChatSidebar({ sessions }: ChatSidebarProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-border bg-surface lg:w-64 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4">
        <h2 className="text-sm font-semibold tracking-wide text-foreground">
          历史会话
        </h2>
        <button
          type="button"
          className="rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-accent hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          新建会话
        </button>
      </div>

      <ul className="flex gap-2 overflow-x-auto px-3 py-3 lg:flex-col lg:gap-1 lg:overflow-y-auto lg:px-3 lg:py-3">
        {sessions.map((session) => (
          <li key={session.id} className="min-w-[11rem] shrink-0 lg:min-w-0">
            <div
              aria-current={session.active ? "true" : undefined}
              className={[
                "rounded-sm border px-3 py-2.5 text-sm leading-6",
                session.active
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-background text-foreground",
              ].join(" ")}
            >
              {session.title}
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
