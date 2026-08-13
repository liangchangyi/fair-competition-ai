"use client";

import Link from "next/link";
import { getReviewErrorDisplayMessage } from "@/lib/review/map-review-external-errors";
import { HumanReviewPanel } from "@/components/review/human-review-panel";
import type { HistoryRecord } from "@/types/history";
import {
  HUMAN_REVIEW_STATUS_LABELS,
  type HumanReviewInfo,
} from "@/types/human-review";
import { HistoryPolicyFiles } from "./history-policy-files";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryDetailPanelProps = {
  record: HistoryRecord;
  onClose: () => void;
  onHumanReviewSaved?: (taskId: string, info: HumanReviewInfo) => void;
};

export function HistoryDetailPanel({
  record,
  onClose,
  onHumanReviewSaved,
}: HistoryDetailPanelProps) {
  const { detail } = record;
  const hasModelInfo =
    Boolean(detail.modelProvider) ||
    Boolean(detail.modelName) ||
    Boolean(detail.promptVersion);
  const canEditHumanReview = record.status === "已完成";

  return (
    <aside className="rounded-sm border border-border bg-surface px-4 py-4 sm:px-5">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="text-xs tracking-wide text-muted">任务详情</p>
          <h3 className="mt-1 text-base font-semibold text-foreground">
            {record.taskId}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-sm border border-border px-2.5 py-1.5 text-xs text-muted hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          关闭
        </button>
      </div>

      <section className="space-y-4 text-sm leading-7 text-foreground">
        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            基本信息
          </h4>
          <dl className="mt-2 space-y-1">
            <div>任务编号：{record.taskId}</div>
            <div>政策名称：{record.policyName}</div>
            <div>制定主体：{record.authority}</div>
            <div>政策类型：{record.policyType}</div>
            <div>创建时间：{record.createdAt}</div>
            <div>更新时间：{detail.updatedAt}</div>
            {detail.completedAt ? (
              <div>完成时间：{detail.completedAt}</div>
            ) : null}
            {detail.failedAt ? <div>失败时间：{detail.failedAt}</div> : null}
            <div className="flex flex-wrap items-center gap-2">
              <span>审查状态：</span>
              <HistoryStatusBadge status={record.status} />
            </div>
          </dl>
        </div>

        {record.status === "草稿" ? (
          <p className="text-muted">尚未执行审查</p>
        ) : null}
        {record.status === "处理中" ? (
          <p className="text-muted">正在生成审查结果</p>
        ) : null}

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            审查摘要
          </h4>
          <dl className="mt-2 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span>综合风险：</span>
              <RiskLevelBadge risk={record.overallRisk} />
            </div>
            <div>风险事项数量：{record.riskClauseCount}项</div>
            <div>引用依据数量：{detail.citationCount}项</div>
            <div>来源数量：{detail.sourceCount}项</div>
            <div>需要补充事实数量：{record.missingFactCount}项</div>
            {detail.payloadSummary || detail.overallConclusion ? (
              <div>
                初步结论：
                {detail.payloadSummary ?? detail.overallConclusion}
              </div>
            ) : null}
          </dl>
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            人工复核
          </h4>
          {canEditHumanReview ? (
            <div className="mt-3">
              <HumanReviewPanel
                key={record.id}
                taskId={record.id}
                initial={{
                  status: detail.humanReviewStatus,
                  note: detail.humanReviewNote,
                  reviewedAt: detail.humanReviewedAt,
                }}
                onSaved={(info) => onHumanReviewSaved?.(record.id, info)}
              />
            </div>
          ) : (
            <dl className="mt-2 space-y-1">
              <div>
                复核状态：
                {HUMAN_REVIEW_STATUS_LABELS[detail.humanReviewStatus]}
              </div>
              <div>
                复核意见：
                {detail.humanReviewNote.trim().length > 0
                  ? detail.humanReviewNote
                  : "未填写"}
              </div>
              <div>
                复核时间：
                {detail.humanReviewedAt ?? "本报告尚未经人工复核。"}
              </div>
              <p className="text-xs text-muted">
                仅已完成的审查任务可以保存人工复核。
              </p>
            </dl>
          )}
        </div>

        {detail.factualGaps.length > 0 ? (
          <div>
            <h4 className="text-xs font-medium tracking-wide text-muted">
              事实缺口
            </h4>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {detail.factualGaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {hasModelInfo ? (
          <div>
            <h4 className="text-xs font-medium tracking-wide text-muted">
              模型信息
            </h4>
            <dl className="mt-2 space-y-1">
              {detail.modelProvider ? (
                <div>模型服务商：{detail.modelProvider}</div>
              ) : null}
              {detail.modelName ? <div>模型名称：{detail.modelName}</div> : null}
            </dl>
          </div>
        ) : null}

        <HistoryPolicyFiles reviewTaskId={record.id} />

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            风险结果
          </h4>
          {detail.resultsUnavailable ? (
            <p className="mt-2 text-muted">部分风险分析结果暂时无法读取</p>
          ) : record.status === "草稿" && detail.riskResults.length === 0 ? (
            <p className="mt-2 text-muted">尚未执行审查</p>
          ) : detail.riskResults.length === 0 ? (
            <p className="mt-2 text-muted">该任务尚未生成风险分析结果。</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {detail.riskResults.map((result) => (
                <li
                  key={`${record.id}-${result.sequenceNumber}`}
                  className="rounded-sm border border-border bg-background px-3 py-3"
                >
                  <p>序号：{result.sequenceNumber}</p>
                  <p className="mt-1">政策摘录：{result.originalClause}</p>
                  <p className="mt-2">风险类型：{result.riskType}</p>
                  <p className="mt-1">风险标题：{result.reviewCategory}</p>
                  <p className="mt-1">风险等级：{result.riskLevel}</p>
                  {result.analysis ? (
                    <p className="mt-1">风险分析：{result.analysis}</p>
                  ) : null}
                  {result.missingFacts.length > 0 ? (
                    <div className="mt-2">
                      <p>缺失事实：</p>
                      <ol className="mt-1 list-decimal space-y-1 pl-5">
                        {result.missingFacts.map((fact) => (
                          <li key={fact}>{fact}</li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  {result.revisionSuggestion ? (
                    <p className="mt-1">
                      修改建议：{result.revisionSuggestion}
                    </p>
                  ) : null}
                  {result.citationSummaries.length > 0 ? (
                    <div className="mt-2">
                      <p>引用编号：</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {result.citationSummaries.map((citation) => (
                          <li key={citation}>{citation}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        {record.status === "审查失败" ? (
          <div>
            <h4 className="text-xs font-medium tracking-wide text-muted">
              失败说明
            </h4>
            <p className="mt-2">
              {detail.errorMessage?.trim()
                ? getReviewErrorDisplayMessage({
                    code: detail.errorMessage,
                    fallbackMessage: "审查未成功完成，请稍后重试。",
                  })
                : "审查未成功完成，请稍后重试。"}
            </p>
            <Link
              href="/review"
              className="mt-3 inline-flex text-accent hover:underline"
            >
              重新审查
            </Link>
          </div>
        ) : null}
      </section>
    </aside>
  );
}
