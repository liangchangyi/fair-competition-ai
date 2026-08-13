"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";

type UploadKnowledgeDialogProps = {
  open: boolean;
  onClose: () => void;
};

const fieldClassName =
  "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function UploadKnowledgeDialog({
  open,
  onClose,
}: UploadKnowledgeDialogProps) {
  const [message, setMessage] = useState("");

  if (!open) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("暂未接入数据库");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-knowledge-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-sm border border-border bg-surface shadow-sm"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2
            id="upload-knowledge-title"
            className="text-base font-semibold text-foreground"
          >
            上传知识文件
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
          <Field id="upload-name" label="文件名称">
            <input
              id="upload-name"
              name="name"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="upload-type" label="文件类型">
            <input
              id="upload-type"
              name="type"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="upload-authority" label="制定或发布机关">
            <input
              id="upload-authority"
              name="authority"
              type="text"
              className={fieldClassName}
            />
          </Field>
          <Field id="upload-effect" label="效力状态">
            <select id="upload-effect" name="effect" className={fieldClassName}>
              <option>现行有效</option>
              <option>已废止</option>
              <option>待核验</option>
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="upload-publish-date" label="发布日期">
              <input
                id="upload-publish-date"
                name="publishDate"
                type="date"
                className={fieldClassName}
              />
            </Field>
            <Field id="upload-effective-date" label="生效日期">
              <input
                id="upload-effective-date"
                name="effectiveDate"
                type="date"
                className={fieldClassName}
              />
            </Field>
          </div>
          <Field id="upload-source" label="官方来源地址">
            <input
              id="upload-source"
              name="source"
              type="url"
              className={fieldClassName}
            />
          </Field>

          <div className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-4 py-6 text-center text-sm text-muted">
            当前仅为界面演示，暂未接入文件上传功能。可先进入导入预览，在浏览器本地完成切分核验。
          </div>

          {message ? (
            <p role="status" className="text-sm text-accent">
              {message}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              取消
            </button>
            <Link
              href="/knowledge/import"
              onClick={onClose}
              className="inline-flex h-10 items-center justify-center rounded-sm border border-accent bg-background px-4 text-sm font-medium text-accent hover:bg-[#e8eef5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              进入导入预览
            </Link>
            <button
              type="submit"
              disabled
              className="inline-flex h-10 items-center justify-center rounded-sm bg-[#d9e0e8] px-4 text-sm font-medium text-muted disabled:cursor-not-allowed"
            >
              确认上传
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
