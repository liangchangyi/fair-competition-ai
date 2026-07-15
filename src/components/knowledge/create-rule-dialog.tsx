"use client";

import { useState, type FormEvent, type ReactNode } from "react";

type CreateRuleDialogProps = {
  open: boolean;
  onClose: () => void;
};

const fieldClassName =
  "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function CreateRuleDialog({ open, onClose }: CreateRuleDialogProps) {
  const [message, setMessage] = useState("");

  if (!open) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("暂未接入数据库，规则未保存");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-rule-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-sm border border-border bg-surface shadow-sm"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2
            id="create-rule-title"
            className="text-base font-semibold text-foreground"
          >
            新建审查规则
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-border px-2.5 py-1.5 text-xs text-muted hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            关闭
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
          <Field id="rule-code" label="规则编号">
            <input id="rule-code" name="code" type="text" className={fieldClassName} />
          </Field>
          <Field id="rule-name" label="规则名称">
            <input id="rule-name" name="name" type="text" className={fieldClassName} />
          </Field>
          <Field id="rule-category" label="审查类别">
            <input
              id="rule-category"
              name="category"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="rule-risk-type" label="风险类型">
            <input
              id="rule-risk-type"
              name="riskType"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="rule-keywords" label="关键词">
            <input
              id="rule-keywords"
              name="keywords"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="rule-level" label="默认风险等级">
            <select id="rule-level" name="level" className={fieldClassName}>
              <option>较高</option>
              <option>中等</option>
              <option>不确定</option>
            </select>
          </Field>
          <Field id="rule-behavior" label="禁止或高风险行为">
            <textarea
              id="rule-behavior"
              name="behavior"
              rows={3}
              className={fieldClassName}
            />
          </Field>
          <Field id="rule-facts" label="需要核实的事实">
            <textarea
              id="rule-facts"
              name="facts"
              rows={3}
              className={fieldClassName}
            />
          </Field>
          <Field id="rule-suggestion" label="修改建议模板">
            <textarea
              id="rule-suggestion"
              name="suggestion"
              rows={3}
              className={fieldClassName}
            />
          </Field>

          {message ? (
            <p role="status" className="text-sm text-accent">
              {message}
            </p>
          ) : null}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              取消
            </button>
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              保存规则
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-xs font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}
