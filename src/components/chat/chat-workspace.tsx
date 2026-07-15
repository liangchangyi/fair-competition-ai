import { CitationCard } from "@/components/shared/citation-card";
import {
  DEMO_CITATIONS,
  DEMO_DISCLAIMER,
  DEMO_MESSAGES,
  DEMO_SESSIONS,
} from "@/data/chat-demo";
import { ChatInput } from "./chat-input";
import { ChatMessage } from "./chat-message";
import { ChatSidebar } from "./chat-sidebar";

export function ChatWorkspace() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
      <ChatSidebar sessions={DEMO_SESSIONS} />

      <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
        <header className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
            知识问答
          </h1>
          <p className="mt-1 text-sm leading-6 text-muted">
            基于现行规范、官方案例和审查规则回答公平竞争审查问题
          </p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto flex max-w-4xl flex-col gap-4">
            {DEMO_MESSAGES.map((message) => (
              <ChatMessage key={message.id} message={message} />
            ))}

            <section aria-label="引用依据" className="mt-2">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-foreground">
                引用依据
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {DEMO_CITATIONS.map((citation) => (
                  <CitationCard key={citation.id} citation={citation} />
                ))}
              </div>
              <p
                role="note"
                className="mt-4 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
              >
                {DEMO_DISCLAIMER}
              </p>
            </section>
          </div>
        </div>

        <div className="shrink-0">
          <ChatInput />
        </div>
      </section>
    </div>
  );
}
