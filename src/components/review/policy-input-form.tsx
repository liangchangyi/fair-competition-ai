"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createReviewTask } from "@/app/review/actions";
import { DEMO_POLICY_EXAMPLE } from "@/data/review-demo";
import {
  REVIEW_POLICY_TYPE_OPTIONS,
  type ReviewPolicyType,
  type ReviewTaskCreatedView,
} from "@/types/review-task";

function metadataKey(
  policyName: string,
  authority: string,
  policyType: ReviewPolicyType,
): string {
  return `${policyName.trim()}|${authority.trim()}|${policyType}`;
}

export function PolicyInputForm() {
  const [title, setTitle] = useState("");
  const [authority, setAuthority] = useState("");
  const [policyType, setPolicyType] =
    useState<ReviewPolicyType>("financial_reward");
  const [text, setText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [createdTask, setCreatedTask] = useState<ReviewTaskCreatedView | null>(
    null,
  );
  const [createdMetadataKey, setCreatedMetadataKey] = useState<string | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  const submitLockRef = useRef(false);

  const currentMetadataKey = useMemo(
    () => metadataKey(title, authority, policyType),
    [title, authority, policyType],
  );

  const taskAlreadyCreatedForMetadata =
    createdMetadataKey !== null && createdMetadataKey === currentMetadataKey;

  const submitDisabled = isPending || taskAlreadyCreatedForMetadata;

  useEffect(() => {
    if (!isPending) {
      submitLockRef.current = false;
    }
  }, [isPending]);

  function handleFillExample() {
    setTitle(DEMO_POLICY_EXAMPLE.title);
    setAuthority(DEMO_POLICY_EXAMPLE.authority);
    setText(DEMO_POLICY_EXAMPLE.text);
    setPolicyType("financial_reward");
    setErrorMessage(null);
  }

  function handleContinueEditing() {
    setCreatedTask(null);
  }

  function handleSubmit() {
    if (submitDisabled || submitLockRef.current) {
      return;
    }

    submitLockRef.current = true;
    setErrorMessage(null);

    startTransition(async () => {
      // 仅提交元数据；政策全文保留在浏览器本地状态，不进入 Server Action。
      const result = await createReviewTask({
        policyName: title,
        issuingAuthority: authority.length > 0 ? authority : null,
        policyType,
      });

      if (!result.ok) {
        setErrorMessage(result.message);
        return;
      }

      setCreatedTask({
        taskCode: result.taskCode,
        status: result.status,
        createdAt: result.createdAt,
      });
      setCreatedMetadataKey(metadataKey(title, authority, policyType));
    });
  }

  const fieldClassName =
    "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

  return (
    <div className="flex h-full flex-col border-b border-border bg-surface lg:border-b-0 lg:border-r">
      <div className="border-b border-border px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold tracking-wide text-foreground">
          政策材料输入
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          当前阶段仅创建审查任务，不会保存政策全文，也尚未执行AI分析。
        </p>
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5">
        {createdTask ? (
          <div
            role="status"
            className="rounded-sm border border-[#b7c9b5] bg-[#eef5ee] px-3 py-3"
          >
            <p className="text-sm font-medium text-[#2f5d3a]">审查任务已创建</p>
            <p className="mt-2 text-sm leading-6 text-[#2f5d3a]">
              任务编号：{createdTask.taskCode}
            </p>
            <p className="text-sm leading-6 text-[#2f5d3a]">
              当前状态：草稿
            </p>
            <p className="text-sm leading-6 text-[#2f5d3a]">
              AI分析：尚未开始
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Link
                href="/history"
                className="inline-flex h-9 items-center justify-center rounded-sm bg-accent px-3 text-sm font-medium text-white hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                前往审查记录
              </Link>
              <button
                type="button"
                onClick={handleContinueEditing}
                className="inline-flex h-9 items-center justify-center rounded-sm border border-border bg-background px-3 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                继续编辑当前材料
              </button>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <p
            role="alert"
            className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
          >
            {errorMessage}
          </p>
        ) : null}

        <div>
          <label
            htmlFor="policy-title"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            政策名称
          </label>
          <input
            id="policy-title"
            name="policy_name"
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：某市促进先进制造业发展若干措施"
            disabled={isPending}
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
            name="issuing_authority"
            type="text"
            value={authority}
            onChange={(event) => setAuthority(event.target.value)}
            placeholder="例如：某市人民政府"
            disabled={isPending}
            className={fieldClassName}
          />
        </div>

        <div>
          <label
            htmlFor="policy-type"
            className="text-xs font-medium tracking-wide text-foreground"
          >
            政策类型
          </label>
          <select
            id="policy-type"
            name="policy_type"
            value={policyType}
            onChange={(event) =>
              setPolicyType(event.target.value as ReviewPolicyType)
            }
            disabled={isPending}
            className={fieldClassName}
          >
            {REVIEW_POLICY_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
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
            name="policy_text_local_only"
            rows={10}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="请粘贴需要进行公平竞争审查的政策措施全文或重点条款"
            disabled={isPending}
            className={`${fieldClassName} min-h-40 flex-1 resize-y`}
          />
          <p className="mt-1.5 text-xs leading-5 text-muted">
            政策文本仅在本页编辑，不会提交到服务器，也不会写入数据库。
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleFillExample}
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm font-medium text-accent transition-colors hover:border-accent/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            填入示例政策
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitDisabled}
            aria-busy={isPending}
            className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-[#d9e0e8] disabled:text-muted"
          >
            {isPending
              ? "正在创建审查任务…"
              : taskAlreadyCreatedForMetadata
                ? "任务已创建"
                : "开始初步审查"}
          </button>
        </div>

        <p className="text-xs leading-6 text-muted">
          本阶段点击后仅创建草稿任务，不会执行AI分析。
        </p>
        <p className="text-xs leading-6 text-muted">
          请勿上传国家秘密、商业秘密、个人敏感信息或未经授权的客户材料。
        </p>
      </div>
    </div>
  );
}
