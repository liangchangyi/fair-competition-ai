import { HISTORY_DETAIL_DISCLAIMER } from "@/data/history-demo";
import type { HistoryRecord } from "@/types/history";
import { HistoryStatusBadge } from "./history-status-badge";
import { RiskLevelBadge } from "./risk-level-badge";

type HistoryDetailPanelProps = {
  record: HistoryRecord;
  onClose: () => void;
};

export function HistoryDetailPanel({
  record,
  onClose,
}: HistoryDetailPanelProps) {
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
            <div className="flex flex-wrap items-center gap-2">
              <span>审查状态：</span>
              <HistoryStatusBadge status={record.status} />
            </div>
          </dl>
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            审查摘要
          </h4>
          <dl className="mt-2 space-y-1">
            <div>是否属于审查范围：{record.detail.inScope}</div>
            <div className="flex flex-wrap items-center gap-2">
              <span>综合风险：</span>
              <RiskLevelBadge risk={record.overallRisk} />
            </div>
            <div>风险条款数量：{record.riskClauseCount}项</div>
            <div>引用依据数量：{record.detail.citationCount}项</div>
            <div>需要补充事实数量：{record.missingFactCount}项</div>
          </dl>
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            风险条款摘要
          </h4>
          {record.detail.riskClauses.length === 0 ? (
            <p className="mt-2 text-muted">当前记录暂无风险条款摘要。</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {record.detail.riskClauses.map((clause) => (
                <li
                  key={clause.originalText}
                  className="rounded-sm border border-border bg-background px-3 py-3"
                >
                  <p>政策原文：{clause.originalText}</p>
                  <p className="mt-2">
                    风险类型：{clause.riskTypes.join("、")}
                  </p>
                  <p className="mt-1">风险等级：{clause.riskLevel}</p>
                  <p className="mt-1">
                    对应审查类别：{clause.reviewCategory}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            需要补充的事实
          </h4>
          {record.detail.missingFacts.length === 0 ? (
            <p className="mt-2 text-muted">暂无需要补充的事实。</p>
          ) : (
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {record.detail.missingFacts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ol>
          )}
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            初步结论
          </h4>
          <p className="mt-2">{record.detail.conclusion}</p>
        </div>

        <div>
          <h4 className="text-xs font-medium tracking-wide text-muted">
            引用依据摘要
          </h4>
          {record.detail.citations.length === 0 ? (
            <p className="mt-2 text-muted">暂无引用依据。</p>
          ) : (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {record.detail.citations.map((citation) => (
                <li key={citation}>{citation}</li>
              ))}
            </ul>
          )}
        </div>

        <p
          role="note"
          className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2.5 text-xs leading-6 text-muted"
        >
          {HISTORY_DETAIL_DISCLAIMER}
        </p>
      </section>
    </aside>
  );
}
