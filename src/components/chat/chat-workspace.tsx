"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { KnowledgeAnswerPanel } from "./knowledge-answer-panel";
import { KnowledgeAnswerSourceCard } from "./knowledge-answer-source-card";
import type {
  KnowledgeAnswerPayload,
  KnowledgeAnswerResponse,
  KnowledgeAnswerSource,
} from "@/types/knowledge-answer";
import {
  ANSWER_DISCLAIMER,
  MAX_ANSWER_QUESTION_LENGTH,
} from "@/types/knowledge-answer";

const LOADING_PHASES = [
  "正在检索相关规范……",
  "正在组织证据……",
  "正在生成初步分析……",
  "正在核验引用……",
] as const;

const PLACEHOLDER =
  "例如：某市拟向本地新设制造企业提供专项财政奖励，该措施可能涉及哪些公平竞争审查风险？";

export function ChatWorkspace() {
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingPhaseIndex, setLoadingPhaseIndex] = useState(0);
  const [submittedQuestion, setSubmittedQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState<KnowledgeAnswerPayload | null>(null);
  const [sources, setSources] = useState<KnowledgeAnswerSource[]>([]);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const [retrievalNotice, setRetrievalNotice] = useState<string | null>(null);
  const [highlightedSourceId, setHighlightedSourceId] = useState<string | null>(
    null,
  );
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!submitting) {
      return;
    }

    const timer = window.setInterval(() => {
      setLoadingPhaseIndex((current) =>
        current < LOADING_PHASES.length - 1 ? current + 1 : current,
      );
    }, 1200);

    return () => {
      window.clearInterval(timer);
    };
  }, [submitting]);

  function handleCitationClick(sourceId: string) {
    setHighlightedSourceId(sourceId);
    const element = document.getElementById(`source-${sourceId}`);
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      if (mountedRef.current) {
        setHighlightedSourceId(null);
      }
    }, 1800);
  }

  async function handleSubmit() {
    if (submittingRef.current) {
      return;
    }

    const trimmed = question.trim();
    if (!trimmed) {
      setError({ code: "ANSWER_QUESTION_EMPTY", message: "请输入需要分析的问题" });
      return;
    }

    submittingRef.current = true;
    const currentRequestId = requestIdRef.current + 1;
    requestIdRef.current = currentRequestId;
    setSubmitting(true);
    setLoadingPhaseIndex(0);
    setError(null);
    setAnswer(null);
    setSources([]);
    setRetrievalNotice(null);
    setSubmittedQuestion(trimmed);

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 90_000);

      const response = await fetch("/api/knowledge/answer", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question: trimmed }),
        cache: "no-store",
        signal: controller.signal,
      });

      window.clearTimeout(timeoutId);

      const payload = (await response.json()) as KnowledgeAnswerResponse;

      if (!mountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }

      if (!payload.ok) {
        setError({ code: payload.code, message: payload.message });
        setAnswer(null);
        if (payload.sources) {
          setSources(payload.sources);
        } else {
          setSources([]);
        }
        return;
      }

      setAnswer(payload.answer);
      setSources(payload.sources);
      setError(null);
      setRetrievalNotice(
        payload.meta.retrievalPartialDegraded
          ? "部分辅助检索未完成，本次回答基于已成功检索的规范材料。"
          : null,
      );
    } catch {
      if (!mountedRef.current || currentRequestId !== requestIdRef.current) {
        return;
      }
      setError({
        code: "ANSWER_UNKNOWN_ERROR",
        message: "请求失败，请检查网络后重试",
      });
    } finally {
      if (currentRequestId === requestIdRef.current) {
        submittingRef.current = false;
        if (mountedRef.current) {
          setSubmitting(false);
        }
      }
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  }

  const showInsufficientSources =
    sources.length === 0 &&
    !submitting &&
    !error?.code?.includes("DATA_UNAVAILABLE") &&
    (error?.code === "ANSWER_NO_RELEVANT_SOURCES" ||
      error?.code === "ANSWER_NO_COMPLETED_EMBEDDINGS" ||
      answer?.status === "insufficient_evidence");

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <header className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
        <h1 className="font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
          公平竞争审查知识问答
        </h1>
        <p className="mt-1 text-sm leading-6 text-muted">
          基于当前知识库中的规范文本生成初步分析。回答仅供问题识别和材料定位，不代替法定审查程序或正式法律意见。
        </p>
        <p
          role="note"
          className="mt-3 rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
        >
          {ANSWER_DISCLAIMER}
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          {submitting ? (
            <p role="status" className="text-sm text-accent">
              {LOADING_PHASES[loadingPhaseIndex]}
            </p>
          ) : null}

          {retrievalNotice ? (
            <p role="status" className="text-sm text-muted">
              {retrievalNotice}
            </p>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="rounded-sm border border-[#d4b5b5] bg-[#f7ecec] px-4 py-3 text-sm text-[#7a3030]"
            >
              <p className="font-medium">{error.message}</p>
              <p className="mt-1 text-xs">安全错误代码：{error.code}</p>
            </div>
          ) : null}

          {answer && submittedQuestion ? (
            <KnowledgeAnswerPanel
              question={submittedQuestion}
              answer={answer}
              onCitationClick={handleCitationClick}
            />
          ) : null}

          {showInsufficientSources ? (
            <div className="rounded-sm border border-border bg-surface px-4 py-4 text-sm leading-7 text-muted">
              <p>
                当前知识库未检索到足以支持分析的规范材料。建议补充知识库、调整问题表述或降低语义检索阈值后重新检索。
              </p>
              <Link
                href="/knowledge/search"
                className="mt-3 inline-flex text-accent hover:underline"
              >
                前往语义检索
              </Link>
            </div>
          ) : null}

          {sources.length > 0 ? (
            <section aria-label="检索来源">
              <h2 className="text-sm font-semibold tracking-wide text-foreground">
                检索来源
              </h2>
              <div className="mt-3 grid gap-3">
                {sources.map((source) => (
                  <KnowledgeAnswerSourceCard
                    key={source.sourceId}
                    source={source}
                    highlighted={highlightedSourceId === source.sourceId}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {answer || error ? (
            <p
              role="note"
              className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
            >
              {ANSWER_DISCLAIMER}
            </p>
          ) : null}
        </div>
      </div>

      <div className="shrink-0 border-t border-border bg-surface px-4 py-4 sm:px-6">
        <label htmlFor="chat-question" className="sr-only">
          请输入需要分析的问题
        </label>
        <textarea
          id="chat-question"
          name="question"
          rows={3}
          value={question}
          maxLength={MAX_ANSWER_QUESTION_LENGTH}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={submitting}
          placeholder={PLACEHOLDER}
          className="w-full resize-y rounded-sm border border-border bg-background px-3 py-2.5 text-sm leading-7 text-foreground placeholder:text-muted/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-70"
        />

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-muted">
            {question.length}/{MAX_ANSWER_QUESTION_LENGTH} · Enter 提交，Shift+Enter
            换行
          </p>
          <button
            type="button"
            disabled={submitting}
            aria-busy={submitting}
            onClick={() => {
              void handleSubmit();
            }}
            className="inline-flex h-10 min-w-[8rem] items-center justify-center rounded-sm border border-border bg-accent px-5 text-sm font-medium text-white hover:bg-[#1f3348] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-[#d9e0e8] disabled:text-muted"
          >
            {submitting ? "正在生成…" : "生成初步分析"}
          </button>
        </div>
      </div>
    </section>
  );
}
