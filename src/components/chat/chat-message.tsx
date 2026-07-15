import type { ChatMessage as ChatMessageData } from "@/data/chat-demo";

type ChatMessageProps = {
  message: ChatMessageData;
};

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <article
      className={[
        "max-w-3xl rounded-sm border px-4 py-3.5",
        isUser
          ? "ml-auto border-accent/20 bg-[#e8eef5]"
          : "mr-auto border-border bg-surface",
      ].join(" ")}
    >
      <p className="mb-2 text-xs font-medium tracking-wide text-muted">
        {isUser ? "用户提问" : "AI 回答"}
      </p>
      <div className="space-y-3 text-sm leading-7 text-foreground whitespace-pre-wrap">
        {message.content}
      </div>

      {message.tags && message.tags.length > 0 ? (
        <ul className="mt-4 flex flex-wrap gap-2">
          {message.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-sm border border-border bg-background px-2.5 py-1 text-xs text-accent"
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
