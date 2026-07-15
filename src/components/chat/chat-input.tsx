"use client";

import { useState, type FormEvent } from "react";

export function ChatInput() {
  const [value, setValue] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-border bg-surface px-4 py-4 sm:px-6"
    >
      <label htmlFor="chat-question" className="sr-only">
        请输入公平竞争审查问题
      </label>
      <textarea
        id="chat-question"
        name="question"
        rows={3}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="请输入公平竞争审查问题"
        className="w-full resize-y rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      />

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-muted">
          AI回答仅供研究辅助，请核对引用依据
        </p>
        <button
          type="submit"
          disabled
          className="inline-flex h-10 min-w-[6rem] items-center justify-center rounded-sm border border-border bg-[#d9e0e8] px-5 text-sm font-medium text-muted"
        >
          发送
        </button>
      </div>
    </form>
  );
}
