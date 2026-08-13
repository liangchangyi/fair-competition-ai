"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HistoryStatusBadge } from "@/components/history/history-status-badge";
import { RiskLevelBadge } from "@/components/history/risk-level-badge";
import {
  HumanReviewCurrentStatusSection,
  HumanReviewEventTimeline,
} from "@/components/review/human-review-audit-sections";
import { HumanReviewPanel } from "@/components/review/human-review-panel";
import { PolicyReviewResultPanel } from "@/components/review/policy-review-result-panel";
import { PolicyReviewSourceCard } from "@/components/review/policy-review-source-card";
import { ReviewExportMenu } from "@/components/review/review-export-menu";
import { getOverallRiskDisplayLabel } from "@/lib/review/explain-overall-risk";
import {
  shouldShowLegacyHumanReviewNotice,
  type HumanReviewEventRecord,
} from "@/lib/review/human-review-events";
import { getReviewErrorDisplayMessage } from "@/lib/review/map-review-external-errors";
import type { HistoryRecord } from "@/types/history";
import type { HumanReviewInfo } from "@/types/human-review";
import type {
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";

type Props = {
  record: HistoryRecord;
  answer: PolicyReviewPayload | null;
  sources: PolicyReviewSource[];
  initialEvents: HumanReviewEventRecord[];
};

export function HistoryDetailWorkspace({
  record,
  answer,
  sources,
  initialEvents,
}: Props) {
  const router = useRouter();
  const [humanReview, setHumanReview] = useState<HumanReviewInfo>({
    status: record.detail.humanReviewStatus,
    note: record.detail.humanReviewNote,
    reviewedAt: record.detail.humanReviewedAt,
  });
  const [events, setEvents] = useState(initialEvents);
  const [highlightedSourceId, setHighlightedSourceId] = useState<string | null>(
    null,
  );

  const canHumanReview = record.status === "已完成";
  const canExport = record.status === "已完成" && Boolean(answer);
  const showLegacyNotice = shouldShowLegacyHumanReviewNotice({
    events,
    currentStatus: humanReview.status,
    currentNote: humanReview.note,
  });

  function handleCitationClick(sourceId: string) {
    setHighlightedSourceId(sourceId);
    document
      .getElementById(`review-source-${sourceId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setHighlightedSourceId(null), 1800);
  }

  function handleHumanReviewSaved(info: HumanReviewInfo) {
    setHumanReview(info);
    router.refresh();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-background">
      <header className="border-b border-border px-4 py-5 sm:px-6">
        <Link
          href="/history"
          className="inline-flex text-sm text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          ← 返回审查记录
        </Link>
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs tracking-wide text-muted">审查记录详情</p>
            <h1 className="mt-1 font-serif text-xl font-semibold tracking-wide text-accent sm:text-2xl">
              {record.policyName}
            </h1>
            <p className="mt-2 text-sm text-muted">任务编号：{record.taskId}</p>
          </div>
          {canExport ? <ReviewExportMenu taskId={record.id} /> : null}
        </div>
      </header>

      <div className="space-y-5 px-4 py-5 sm:px-6">
        <section className="rounded-sm border border-border bg-surface px-4 py-4">
          <h2 className="text-sm font-semibold tracking-wide">基本信息</h2>
          <dl className="mt-3 grid gap-2 text-sm leading-7 text-foreground sm:grid-cols-2">
            <div>制定主体：{record.authority}</div>
            <div>政策类型：{record.policyType}</div>
            <div>审查时间：{record.detail.completedAt ?? record.createdAt}</div>
            <div>创建时间：{record.createdAt}</div>
            <div className="flex flex-wrap items-center gap-2">
              <span>审查状态：</span>
              <HistoryStatusBadge status={record.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>AI初步风险提示：</span>
              {answer?.riskAssessmentMeta ? (
                <span className="text-sm font-medium text-foreground">
                  {getOverallRiskDisplayLabel({
                    overallRisk: answer.overallRisk,
                    reasonCode: answer.riskAssessmentMeta.reasonCode,
                  })}
                </span>
              ) : (
                <RiskLevelBadge risk={record.overallRisk} />
              )}
            </div>
          </dl>
        </section>

        {canHumanReview ? (
          <>
            <HumanReviewCurrentStatusSection
              humanReview={humanReview}
              updatedAtLabel={humanReview.reviewedAt}
            />
            <HumanReviewPanel
              key={record.id}
              taskId={record.id}
              initial={humanReview}
              onSaved={handleHumanReviewSaved}
              onEventsUpdated={setEvents}
            />
            <HumanReviewEventTimeline
              events={events}
              showLegacyNotice={showLegacyNotice}
            />
          </>
        ) : (
          <section className="rounded-sm border border-border bg-[#f7f9fb] px-4 py-4 text-sm text-muted">
            仅已完成的审查任务可以保存人工复核。当前状态：{record.status}
          </section>
        )}

        {answer ? (
          <section className="rounded-sm border border-border bg-surface px-4 py-4">
            <h2 className="mb-4 text-sm font-semibold tracking-wide">
              AI初步审查结果
            </h2>
            <PolicyReviewResultPanel
              answer={answer}
              onCitationClick={handleCitationClick}
              taskId={record.id}
              humanReview={humanReview}
              includeHumanReview={false}
            />
          </section>
        ) : (
          <section className="rounded-sm border border-border bg-surface px-4 py-4 text-sm text-muted">
            {record.status === "草稿"
              ? "尚未执行审查，暂无结构化审查结果。"
              : record.status === "处理中"
                ? "正在生成审查结果，请稍后刷新。"
                : record.status === "审查失败"
                  ? getReviewErrorDisplayMessage({
                      code: record.detail.errorMessage ?? "",
                      fallbackMessage: "审查未成功完成，请稍后重试。",
                    })
                  : "结构化审查结果暂时无法读取。"}
          </section>
        )}

        {sources.length > 0 ? (
          <section aria-label="引用来源">
            <h2 className="text-sm font-semibold tracking-wide">引用来源</h2>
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
      </div>
    </div>
  );
}
