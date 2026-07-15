"use client";

import { useState, type FormEvent } from "react";
import { DEMO_POLICY_EXAMPLE } from "@/data/review-demo";

export function PolicyInputForm() {
  const [title, setTitle] = useState("");
  const [authority, setAuthority] = useState("");
  const [text, setText] = useState("");

  function handleFillExample() {
    setTitle(DEMO_POLICY_EXAMPLE.title);
    setAuthority(DEMO_POLICY_EXAMPLE.authority);
    setText(DEMO_POLICY_EXAMPLE.text);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  const fieldClassName =
    "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-full flex-col border-b border-border bg-surface lg:border-b-0 lg:border-r"
    >
      <div className="border-b border-border px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold tracking-wide text-foreground">
          政策材料输入
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          粘贴政策措施文本，生成初步公平竞争风险分析
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5">
        <div>
          <label
            htmlFor="policy-title"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            政策名称
          </label>
          <input
            id="policy-title"
            name="title"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：某市促进先进制造业发展若干措施"
            className={fieldClassName}
          />
        </div>

        <div>
          <label
            htmlFor="policy-authority"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            制定主体
          </label>
          <input
            id="policy-authority"
            name="authority"
            type="text"
            value={authority}
            onChange={(event) => setAuthority(event.target.value)}
            placeholder="例如：某市人民政府"
            className={fieldClassName}
          />
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <label
            htmlFor="policy-text"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            政策文本
          </label>
          <textarea
            id="policy-text"
            name="text"
            rows={10}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="请粘贴需要进行公平竞争审查的政策措施全文或重点条款"
            className={`${fieldClassName} min-h-40 flex-1 resize-y`}
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleFillExample}
            className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent transition-colors hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            填入示例政策
          </button>
          <button
            type="submit"
            className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            开始初步审查
          </button>
        </div>

        <p className="text-xs leading-6 text-muted">
          请勿上传国家秘密、商业秘密、个人敏感信息或未经授权的客户材料。
        </p>
      </div>
    </form>
  );
}
