"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { DEMO_POLICY_EXAMPLE } from "@/data/review-demo";
import { PolicyFileUploadPanel,
  type ExtractedPolicyText,
} from "./policy-file-upload-panel";
import { PolicyReviewResultPanel } from "./policy-review-result-panel";
import {
  HumanReviewCurrentStatusSection,
  HumanReviewEventTimeline,
} from "./human-review-audit-sections";
import { HumanReviewPanel } from "./human-review-panel";
import { PolicyReviewSourceCard } from "./policy-review-source-card";
import { ReviewExportMenu } from "./review-export-menu";
import {
  REVIEW_POLICY_TYPE_OPTIONS,
  type ReviewPolicyType,
} from "@/types/review-task";
import type {
  PolicyReviewAnalyzeResponse,
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";
import {
  MAX_POLICY_INPUT_LENGTH,
  POLICY_INPUT_NEAR_LIMIT_THRESHOLD,
  validatePolicyInput,
  getNormalizedPolicyInputCharacterCount,
} from "@/lib/review/validate-policy-input";
import {
  getReviewErrorDisplayMessage,
  shouldOfferReviewRetry,
} from "@/lib/review/map-review-external-errors";
import {
  activeReviewTaskStatusMessage,
} from "@/lib/review/review-task-polling-config";
import { ACTIVE_REVIEW_DATA_UNAVAILABLE_MESSAGE } from "@/lib/review/active-review-query-names";
import type { ActiveReviewTaskSnapshot } from "@/types/review-task-status";
import { useReviewTaskStatusPolling } from "./use-review-task-status-polling";
import {
  POLICY_REVIEW_DISCLAIMER,
} from "@/types/policy-review";
import type { PolicyFile, PolicyFileLinkResult } from "@/types/policy-file";
import {
  createDefaultHumanReview,
  type HumanReviewInfo,
} from "@/types/human-review";
import {
  shouldShowLegacyHumanReviewNotice,
  type HumanReviewEventRecord,
} from "@/lib/review/human-review-events";

const LOADING_PHASES = [
  "正在创建审查任务…",
  "正在生成AI初步风险提示…",
  "正在识别政策风险片段…",
  "正在检索相关规范…",
  "正在核验引用和政策摘录…",
  "正在保存审查结果…",
] as const;

type ReviewWorkspaceProps = {
  initialActiveTask?: ActiveReviewTaskSnapshot | null;
  initialActiveTaskLoadUnavailable?: boolean;
  initialAuthSessionUnavailable?: string | null;
};

export function ReviewWorkspace({
  initialActiveTask = null,
  initialActiveTaskLoadUnavailable = false,
  initialAuthSessionUnavailable = null,
}: ReviewWorkspaceProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [authority, setAuthority] = useState("");
  const [policyType, setPolicyType] =
    useState<ReviewPolicyType>("financial_reward");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingPhaseIndex, setLoadingPhaseIndex] = useState(0);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const [answer, setAnswer] = useState<PolicyReviewPayload | null>(null);
  const [sources, setSources] = useState<PolicyReviewSource[]>([]);
  const [taskCode, setTaskCode] = useState<string | null>(
    initialActiveTask?.taskCode ?? null,
  );
  const [notice, setNotice] = useState<string | null>(
    initialActiveTask ? "已有一项初步审查正在进行" : null,
  );
  const [activeTaskBlocked, setActiveTaskBlocked] = useState(
    Boolean(initialActiveTask) || initialActiveTaskLoadUnavailable,
  );
  const [highlightedSourceId, setHighlightedSourceId] = useState<string | null>(
    null,
  );
  const [uploadedFile, setUploadedFile] = useState<PolicyFile | null>(null);
  const [reviewTaskUuid, setReviewTaskUuid] = useState<string | null>(
    initialActiveTask?.taskId ?? null,
  );
  const [pollTaskId, setPollTaskId] = useState<string | null>(
    initialActiveTask?.taskId ?? null,
  );
  const [humanReview, setHumanReview] = useState<HumanReviewInfo>(
    createDefaultHumanReview(),
  );
  const [humanReviewEvents, setHumanReviewEvents] = useState<
    HumanReviewEventRecord[]
  >([]);
  const [extractedInfo, setExtractedInfo] = useState<{
    filename: string;
    characterCount: number;
  } | null>(null);
  const [pendingExtraction, setPendingExtraction] =
    useState<ExtractedPolicyText | null>(null);
  const requestIdRef = useRef(0);
  const submittingRef = useRef(false);
  const submitPromiseRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);

  const {
    state: pollState,
    polling: statusPolling,
    stopPolling,
    resetPolling,
  } = useReviewTaskStatusPolling(submitting ? null : pollTaskId);

  const recoveredTaskStatus =
    pollState.status ?? initialActiveTask?.status ?? null;
  const trackingInProgress =
    Boolean(pollTaskId) &&
    !answer &&
    !submitting &&
    (recoveredTaskStatus === null ||
      recoveredTaskStatus === "draft" ||
      recoveredTaskStatus === "processing");
  const showRecoveredTaskPanel =
    Boolean(pollTaskId) &&
    !submitting &&
    !answer &&
    (trackingInProgress ||
      recoveredTaskStatus === "completed" ||
      recoveredTaskStatus === "failed");

  const normalizedCharacterCount = useMemo(
    () => getNormalizedPolicyInputCharacterCount(text),
    [text],
  );
  const policyInputValidation = useMemo(() => validatePolicyInput(text), [text]);
  const policyTextReady = policyInputValidation.valid;
  const nearPolicyLimit =
    normalizedCharacterCount >= POLICY_INPUT_NEAR_LIMIT_THRESHOLD &&
    normalizedCharacterCount <= MAX_POLICY_INPUT_LENGTH;
  const canStartReview =
    policyTextReady &&
    !submitting &&
    !trackingInProgress &&
    !initialActiveTaskLoadUnavailable &&
    title.trim().length > 0 &&
    authority.trim().length > 0;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!submitting) return;
    const timer = window.setInterval(() => {
      setLoadingPhaseIndex((current) =>
        current < LOADING_PHASES.length - 1 ? current + 1 : current,
      );
    }, 1400);
    return () => window.clearInterval(timer);
  }, [submitting]);

  function handleCitationClick(sourceId: string) {
    setHighlightedSourceId(sourceId);
    document
      .getElementById(`review-source-${sourceId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      if (mountedRef.current) setHighlightedSourceId(null);
    }, 1800);
  }

  function applyExtractedText(payload: ExtractedPolicyText) {
    setText(payload.text);
    setExtractedInfo({
      filename: payload.filename,
      characterCount: payload.characterCount,
    });
  }

  function handleExtractedText(payload: ExtractedPolicyText) {
    // 文本框已有内容时不得直接覆盖，交由页面内确认框决定
    if (text.trim().length > 0) {
      setPendingExtraction(payload);
      return;
    }
    applyExtractedText(payload);
  }

  function handleConfirmReplaceText() {
    if (pendingExtraction) {
      applyExtractedText(pendingExtraction);
    }
    setPendingExtraction(null);
  }

  function handleKeepExistingText() {
    setPendingExtraction(null);
  }

  function handleFillExample() {
    if (submitting) return;
    setTitle(DEMO_POLICY_EXAMPLE.title);
    setAuthority(DEMO_POLICY_EXAMPLE.authority);
    setText(DEMO_POLICY_EXAMPLE.text);
    setPolicyType("financial_reward");
    setError(null);
  }

  function handleRestartReview() {
    if (submitting) return;
    setError(null);
    setAnswer(null);
    setNotice(null);
    setActiveTaskBlocked(false);
    setTaskCode(null);
    setReviewTaskUuid(null);
    setPollTaskId(null);
    resetPolling();
    stopPolling();
    setHumanReview(createDefaultHumanReview());
    setHumanReviewEvents([]);
    setSources([]);
  }

  async function handleSubmit() {
    if (submittingRef.current || submitPromiseRef.current) {
      return;
    }

    submittingRef.current = true;
    const currentRequestId = requestIdRef.current + 1;
    requestIdRef.current = currentRequestId;
    const requestKey = crypto.randomUUID();

    setSubmitting(true);
    setLoadingPhaseIndex(0);
    setError(null);
    setAnswer(null);
    setSources([]);
    setTaskCode(null);
    setReviewTaskUuid(null);
    setPollTaskId(null);
    resetPolling();
    setHumanReview(createDefaultHumanReview());
    setHumanReviewEvents([]);
    setNotice(null);
    setActiveTaskBlocked(false);

    const run = (async () => {
      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 180_000);

        const response = await fetch("/api/review/analyze", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            policyName: title,
            issuingAuthority: authority,
            policyType,
            policyText: text,
            requestKey,
          }),
          cache: "no-store",
          signal: controller.signal,
        });

        window.clearTimeout(timeoutId);
        const payload = (await response.json()) as PolicyReviewAnalyzeResponse;

        if (!mountedRef.current || currentRequestId !== requestIdRef.current) {
          return;
        }

        if (!payload.ok) {
          setError({
            code: payload.code,
            message: getReviewErrorDisplayMessage({
              code: payload.code,
              fallbackMessage: payload.message,
            }),
          });
          if (payload.sources) setSources(payload.sources);
          if (payload.task) {
            setTaskCode(payload.task.taskCode);
            setReviewTaskUuid(payload.task.id);
          }
          return;
        }

        setTaskCode(payload.task.taskCode);
        setReviewTaskUuid(payload.task.id);

        if (payload.blockedByActiveTask) {
          setActiveTaskBlocked(true);
          setPollTaskId(payload.task.id);
          setNotice(
            payload.duplicateMessage ??
              "已有一项初步审查正在进行，请等待完成后再发起新的审查。",
          );
          return;
        }

        setActiveTaskBlocked(false);

        if (payload.duplicated && payload.task.status === "processing") {
          setPollTaskId(payload.task.id);
          setNotice(
            payload.duplicateMessage ??
              "该审查请求正在处理中，请勿重复提交。",
          );
          return;
        }

        if (payload.duplicated && payload.task.status === "pending") {
          setPollTaskId(payload.task.id);
          setNotice("已有一项初步审查正在进行");
          return;
        }

        if (payload.duplicated && payload.task.status === "failed") {
          setError({
            code: payload.task.errorCode ?? "REVIEW_UNKNOWN_ERROR",
            message: getReviewErrorDisplayMessage({
              code: payload.task.errorCode ?? "REVIEW_UNKNOWN_ERROR",
              fallbackMessage:
                payload.duplicateMessage ??
                "该审查请求此前已失败，请重新审查。",
            }),
          });
          return;
        }

        if (!payload.answer) {
          setError({
            code: "REVIEW_UNKNOWN_ERROR",
            message: "审查结果暂不可用，请稍后重试",
          });
          return;
        }

        setAnswer(payload.answer);
        setSources(payload.sources ?? []);
        setPollTaskId(null);
        stopPolling();
        setHumanReview(createDefaultHumanReview());
    setHumanReviewEvents([]);
        setNotice(
          payload.duplicateMessage ??
            (payload.meta?.retrievalPartialDegraded
              ? "部分辅助检索未完成，本次审查基于已成功检索的规范材料。"
              : null),
        );

        if (
          uploadedFile &&
          !uploadedFile.reviewTaskId &&
          payload.task.id
        ) {
          try {
            const linkResponse = await fetch(
              `/api/files/policy/${uploadedFile.id}/link-review`,
              {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ reviewTaskId: payload.task.id }),
                cache: "no-store",
              },
            );
            const linkPayload =
              (await linkResponse.json()) as PolicyFileLinkResult;
            if (
              linkPayload.ok &&
              mountedRef.current &&
              currentRequestId === requestIdRef.current
            ) {
              setUploadedFile(linkPayload.file);
            }
          } catch {
            // 关联失败不影响审查结果展示
          }
        }
      } catch (error: unknown) {
        if (!mountedRef.current || currentRequestId !== requestIdRef.current) {
          return;
        }
        const timedOut =
          error instanceof DOMException && error.name === "AbortError";
        setError({
          code: timedOut ? "REVIEW_CLIENT_TIMEOUT" : "REVIEW_UNKNOWN_ERROR",
          message: timedOut
            ? "操作等待时间过长，请确认当前状态后重试。"
            : "请求失败，请检查网络后重试",
        });
      } finally {
        if (mountedRef.current && currentRequestId === requestIdRef.current) {
          submittingRef.current = false;
          submitPromiseRef.current = null;
          setSubmitting(false);
        }
      }
    })();

    submitPromiseRef.current = run;
    await run;
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSubmit();
  }

  const fieldClassName =
    "mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
        <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
          政策审查
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted">
          基于现有规范知识库，对政策措施进行初步公平竞争审查。结果用于识别风险条款和事实缺口，不代替法定审查程序或正式法律意见。
        </p>
        <p
          role="note"
          className="mt-3 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
        >
          {POLICY_REVIEW_DISCLAIMER}
        </p>
      </header>

      <div className="grid min-h-0 flex-1 overflow-hidden lg:grid-cols-[minmax(280px,380px)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto border-b border-border bg-surface lg:border-b-0 lg:border-r">
          <div className="border-b border-border px-4 py-4 sm:px-5">
            <h2 className="text-sm font-semibold tracking-wide">政策材料输入</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              政策文本仅在本次请求中处理。数据库只保存哈希、字符数和结构化结果，不保存完整原文。
            </p>
          </div>

          <form
            className="flex flex-col gap-4 px-4 py-4 sm:px-5"
            onSubmit={handleFormSubmit}
            noValidate
          >
            {initialAuthSessionUnavailable ? (
              <div
                role="alert"
                className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
              >
                <p>{initialAuthSessionUnavailable}</p>
              </div>
            ) : null}

            {initialActiveTaskLoadUnavailable ? (
              <div
                role="alert"
                className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
              >
                <p>{ACTIVE_REVIEW_DATA_UNAVAILABLE_MESSAGE}</p>
                <button
                  type="button"
                  onClick={() => router.refresh()}
                  className="mt-2 inline-flex h-9 items-center justify-center rounded-sm border border-border bg-white px-3 text-sm text-accent hover:bg-[#f7f9fb]"
                >
                  重新加载
                </button>
              </div>
            ) : null}

            {taskCode ? (
              <p role="status" className="text-sm text-accent">
                任务编号：{taskCode}
                {answer ? " · 已完成初步审查" : null}
              </p>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-3 py-2.5 text-sm text-[#7a3030]"
              >
                <p>{error.message}</p>
                <p className="mt-1 text-xs">安全错误代码：{error.code}</p>
                {shouldOfferReviewRetry(error.code) ? (
                  <button
                    type="button"
                    onClick={handleRestartReview}
                    disabled={submitting}
                    className="mt-3 inline-flex h-9 items-center justify-center rounded-sm border border-[#d4b5b5] bg-white px-3 text-sm text-[#7a3030] disabled:opacity-60"
                  >
                    重新审查
                  </button>
                ) : null}
              </div>
            ) : null}

            <div>
              <label htmlFor="policy-title" className="text-xs font-medium">
                政策名称
              </label>
              <input
                id="policy-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                disabled={submitting}
                placeholder="例如：某市促进先进制造业发展若干措施"
                className={fieldClassName}
              />
            </div>

            <div>
              <label htmlFor="policy-authority" className="text-xs font-medium">
                发文机关
              </label>
              <input
                id="policy-authority"
                value={authority}
                onChange={(event) => setAuthority(event.target.value)}
                disabled={submitting}
                placeholder="例如：某市人民政府"
                className={fieldClassName}
              />
            </div>

            <div>
              <label htmlFor="policy-type" className="text-xs font-medium">
                政策类型
              </label>
              <select
                id="policy-type"
                value={policyType}
                onChange={(event) =>
                  setPolicyType(event.target.value as ReviewPolicyType)
                }
                disabled={submitting}
                className={fieldClassName}
              >
                {REVIEW_POLICY_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <PolicyFileUploadPanel
              reviewTaskId={reviewTaskUuid}
              disabled={submitting}
              onFileChange={setUploadedFile}
              onExtractedText={handleExtractedText}
            />

            <div>
              <label htmlFor="policy-text" className="text-xs font-medium">
                政策文本
              </label>
              <textarea
                id="policy-text"
                rows={12}
                value={text}
                onChange={(event) => setText(event.target.value)}
                disabled={submitting}
                placeholder="请粘贴需要进行公平竞争审查的政策措施全文或重点条款"
                className={`${fieldClassName} min-h-48 resize-y`}
              />
              <p className="mt-1.5 text-xs text-muted">
                {normalizedCharacterCount} / {MAX_POLICY_INPUT_LENGTH}
              </p>
              {nearPolicyLimit ? (
                <p role="status" className="mt-1.5 text-xs text-[#7a5a20]">
                  政策文本已接近当前支持的最大长度，请确认是否需要拆分后审查。
                </p>
              ) : null}
              {!policyTextReady && text.trim().length > 0 ? (
                <p role="alert" className="mt-1.5 text-xs text-[#7a3030]">
                  {policyInputValidation.valid
                    ? null
                    : policyInputValidation.message}
                </p>
              ) : null}
              {extractedInfo ? (
                <p
                  role="status"
                  className="mt-2 text-xs leading-6 text-accent"
                >
                  正文提取完成，共{extractedInfo.characterCount}
                  个字符，请核对后开始审查。
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleFillExample}
                disabled={submitting}
                className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm text-accent disabled:opacity-60"
              >
                填入示例政策
              </button>
              <button
                type="submit"
                disabled={!canStartReview}
                aria-busy={submitting || trackingInProgress}
                className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-[#d9e0e8] disabled:text-muted"
              >
                {submitting
                  ? "正在创建审查任务…"
                  : trackingInProgress
                    ? "正在生成AI初步风险提示…"
                    : "开始初步审查"}
              </button>
            </div>

            <p className="text-xs leading-6 text-muted">
              请勿上传国家秘密、商业秘密、个人敏感信息或未经授权的客户材料。文件上传仅保存原件，不会自动开始审查。
            </p>
            <Link href="/history" className="text-sm text-accent hover:underline">
              前往审查记录
            </Link>
          </form>
        </div>

        <section
          aria-label="审查结果"
          className="min-h-0 overflow-y-auto bg-background px-4 py-4 sm:px-6"
        >
          {submitting ? (
            <p role="status" className="text-sm text-accent">
              {LOADING_PHASES[loadingPhaseIndex]}
            </p>
          ) : null}

          {showRecoveredTaskPanel ? (
            <div
              role="status"
              className="mb-4 rounded-sm border border-border bg-[#e8eef5] px-4 py-4 text-sm text-accent"
            >
              <p className="font-medium">
                {recoveredTaskStatus === "completed"
                  ? "初步审查已完成"
                  : recoveredTaskStatus === "failed"
                    ? "审查任务已结束"
                    : "已有一项初步审查正在进行"}
              </p>
              {taskCode ? (
                <p className="mt-1 text-xs text-muted">任务编号：{taskCode}</p>
              ) : null}
              {initialActiveTask?.createdAt ? (
                <p className="mt-1 text-xs text-muted">
                  创建时间：{initialActiveTask.createdAt}
                </p>
              ) : null}
              {(pollState.updatedAt ?? initialActiveTask?.updatedAt) ? (
                <p className="mt-1 text-xs text-muted">
                  最近更新：
                  {pollState.updatedAt ?? initialActiveTask?.updatedAt}
                </p>
              ) : null}

              {recoveredTaskStatus === "draft" ||
              recoveredTaskStatus === "processing" ? (
                <p className="mt-3 leading-7">
                  {activeReviewTaskStatusMessage(recoveredTaskStatus)}
                </p>
              ) : null}

              {pollState.terminalMessage ? (
                <p className="mt-3 leading-7">{pollState.terminalMessage}</p>
              ) : null}

              {pollState.terminalErrorMessage ? (
                <p className="mt-3 leading-7 text-[#7a3030]">
                  {pollState.terminalErrorMessage}
                </p>
              ) : null}

              {pollState.pollRetryNotice ? (
                <p className="mt-3 text-xs leading-6 text-muted">
                  {pollState.pollRetryNotice}
                </p>
              ) : null}

              {pollState.authNotice ? (
                <p className="mt-3 text-xs leading-6 text-[#7a3030]">
                  {pollState.authNotice}
                </p>
              ) : null}

              {statusPolling &&
              (recoveredTaskStatus === "draft" ||
                recoveredTaskStatus === "processing") ? (
                <p className="mt-2 text-xs text-muted">正在同步任务状态……</p>
              ) : null}

              {recoveredTaskStatus === "completed" &&
              (pollState.resultUrl ?? reviewTaskUuid) ? (
                <Link
                  href={pollState.resultUrl ?? `/history/${reviewTaskUuid}`}
                  className="mt-3 inline-flex text-sm font-medium hover:underline"
                >
                  查看审查结果
                </Link>
              ) : null}

              {recoveredTaskStatus === "failed" ? (
                <button
                  type="button"
                  onClick={handleRestartReview}
                  className="mt-3 inline-flex h-9 items-center justify-center rounded-sm border border-border bg-white px-3 text-sm text-accent hover:bg-[#f7f9fb]"
                >
                  重新审查
                </button>
              ) : null}

              {reviewTaskUuid && trackingInProgress ? (
                <Link
                  href={`/history/${reviewTaskUuid}`}
                  className="mt-3 ml-0 inline-flex text-sm font-medium hover:underline sm:ml-4"
                >
                  查看当前任务
                </Link>
              ) : null}
            </div>
          ) : null}

          {notice && !showRecoveredTaskPanel ? (
            <div
              role="status"
              className="mb-4 rounded-sm border border-border bg-[#e8eef5] px-3 py-2.5 text-sm text-accent"
            >
              <p>{notice}</p>
              {activeTaskBlocked && reviewTaskUuid ? (
                <Link
                  href={`/history/${reviewTaskUuid}`}
                  className="mt-2 inline-flex text-sm font-medium hover:underline"
                >
                  查看当前任务
                </Link>
              ) : null}
            </div>
          ) : null}

          {!submitting &&
          !answer &&
          !error &&
          !showRecoveredTaskPanel &&
          !initialActiveTaskLoadUnavailable ? (
            <p className="text-sm leading-7 text-muted">
              填写并提交政策材料后，将在此展示初步审查结果、风险事项和规范来源。
            </p>
          ) : null}

          {answer ? (
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold tracking-wide">
                  AI初步审查结果
                </h2>
                {taskCode ? (
                  <p className="mt-1 text-xs text-muted">任务编号：{taskCode}</p>
                ) : null}
              </div>
              <ReviewExportMenu
                taskId={reviewTaskUuid}
                disabled={submitting}
              />
            </div>
          ) : null}

          {answer && reviewTaskUuid ? (
            <>
              <HumanReviewCurrentStatusSection humanReview={humanReview} />
              <HumanReviewPanel
                key={reviewTaskUuid}
                taskId={reviewTaskUuid}
                initial={humanReview}
                onSaved={setHumanReview}
                onEventsUpdated={setHumanReviewEvents}
              />
              <HumanReviewEventTimeline
                events={humanReviewEvents}
                showLegacyNotice={shouldShowLegacyHumanReviewNotice({
                  events: humanReviewEvents,
                  currentStatus: humanReview.status,
                  currentNote: humanReview.note,
                })}
              />
            </>
          ) : null}

          {answer ? (
            <PolicyReviewResultPanel
              answer={answer}
              onCitationClick={handleCitationClick}
              taskId={reviewTaskUuid}
              humanReview={humanReview}
              onHumanReviewSaved={setHumanReview}
              includeHumanReview={false}
            />
          ) : null}

          {sources.length > 0 ? (
            <section aria-label="检索来源" className="mt-6">
              <h2 className="text-sm font-semibold">检索来源</h2>
              <div className="mt-3 grid gap-3">
                {sources.map((source) => (
                  <PolicyReviewSourceCard
                    key={source.sourceId}
                    source={source}
                    highlighted={highlightedSourceId === source.sourceId}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </section>
      </div>

      {pendingExtraction ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="replace-policy-text-title"
            className="w-full max-w-md rounded-sm border border-border bg-surface shadow-sm"
          >
            <div className="border-b border-border px-5 py-4">
              <h2
                id="replace-policy-text-title"
                className="text-base font-semibold text-foreground"
              >
                文本框中已有内容
              </h2>
            </div>
            <div className="px-5 py-4 text-sm leading-7 text-foreground">
              <p>文本框中已有内容，是否使用文件正文替换？</p>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={handleKeepExistingText}
                className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-background px-4 text-sm text-foreground hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                保留现有文本
              </button>
              <button
                type="button"
                onClick={handleConfirmReplaceText}
                className="inline-flex h-10 items-center justify-center rounded-sm bg-accent px-4 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                替换现有文本
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
