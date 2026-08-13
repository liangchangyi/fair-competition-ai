import {
  buildReviewExportView,
  type ReviewExportView,
} from "@/lib/review/build-review-export-view";
import type { ExportableReviewReport } from "@/lib/review/load-exportable-review";
import { HUMAN_REVIEW_DISCLAIMER } from "@/types/human-review";

type Props = {
  report: ExportableReviewReport;
};

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="report-section">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p>无</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={`${title}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ExportReportBody({ view }: { view: ReviewExportView }) {
  return (
    <>
      <section className="report-section">
        <h2>一、基本信息</h2>
        <dl className="grid gap-2 text-sm leading-7">
          <div>
            <dt className="inline font-medium">政策名称：</dt>
            <dd className="inline">{view.policyName}</dd>
          </div>
          <div>
            <dt className="inline font-medium">发文机关：</dt>
            <dd className="inline">{view.issuingAuthority}</dd>
          </div>
          <div>
            <dt className="inline font-medium">任务编号：</dt>
            <dd className="inline">{view.taskCode}</dd>
          </div>
          <div>
            <dt className="inline font-medium">审查时间：</dt>
            <dd className="inline">{view.reviewedAt}</dd>
          </div>
        </dl>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-7">
          <span className="font-medium">审查摘要：</span>
          {view.summary}
        </p>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
          <span className="font-medium">审查范围：</span>
          {view.reviewScope}
        </p>
      </section>

      <section className="report-section">
        <h2>二、AI初步审查结果</h2>
        <h3 className="text-base font-semibold">{view.aiAssessment.sectionTitle}</h3>
        <p className="mt-2 text-sm leading-7">
          <span className="font-medium">当前提示：</span>
          {view.aiAssessment.overallRiskLabel}
        </p>
        <p className="mt-2 text-sm leading-7 text-muted">
          {view.aiAssessment.disclaimer}
        </p>
      </section>

      <section className="report-section export-expanded-panel">
        <h2>三、判断依据</h2>
        {view.aiAssessment.isLegacy ? (
          view.legacyNotices
            .filter((item) => item.includes("风险判断依据"))
            .map((notice) => (
              <p key={notice} className="text-sm leading-7 text-muted">
                {notice}
              </p>
            ))
        ) : (
          <dl className="space-y-2 text-sm leading-7">
            {view.aiAssessment.reasonExplanation ? (
              <div>
                <dt className="font-medium">判断原因：</dt>
                <dd>{view.aiAssessment.reasonExplanation}</dd>
              </div>
            ) : null}
            {view.aiAssessment.riskCountsLine ? (
              <div>
                <dt className="font-medium">风险事项：</dt>
                <dd>{view.aiAssessment.riskCountsLine}</dd>
              </div>
            ) : null}
            {view.aiAssessment.verificationLine ? (
              <div>
                <dt className="font-medium">其他需要核实：</dt>
                <dd>{view.aiAssessment.verificationLine}</dd>
              </div>
            ) : null}
            {view.aiAssessment.ruleVersion ? (
              <div>
                <dt className="font-medium">风险规则版本：</dt>
                <dd>{view.aiAssessment.ruleVersion}</dd>
              </div>
            ) : null}
          </dl>
        )}
      </section>

      <section className="report-section">
        <h2>四、风险事项</h2>
        {view.riskItems.length === 0 ? (
          <p className="text-sm leading-7">
            本次未识别出需单独列明的风险事项。
          </p>
        ) : (
          <div className="space-y-4">
            {view.riskItems.map((item, index) => (
              <article
                key={`${item.title}-${index}`}
                className="risk-card rounded-sm border border-border px-4 py-3"
              >
                <h3 className="text-base font-semibold">
                  （{index + 1}）{item.title}
                </h3>
                <p className="mt-2 text-sm">
                  风险级别：{item.riskLevelLabel}
                  {" · "}
                  公平竞争审查类别：{item.riskTypeLabel}
                </p>
                <p className="mt-2 text-sm leading-7">
                  涉及政策位置：{item.policyLocation}
                </p>
                <p className="mt-3 text-xs font-medium text-muted">
                  政策原文摘录
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-7">
                  {item.policyExcerpt}
                </p>
                <p className="mt-3 text-sm leading-7">
                  <span className="font-medium">初步问题说明：</span>
                  {item.issue}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7">
                  <span className="font-medium">初步分析：</span>
                  {item.analysis}
                </p>
                <p className="mt-2 text-sm leading-7">
                  <span className="font-medium">规范依据：</span>
                  {item.legalBasis}
                </p>
                {item.missingFacts.length > 0 ? (
                  <div className="mt-2">
                    <p className="text-sm font-medium">建议人工核查事项</p>
                    <ul className="mt-1 list-disc pl-5 text-sm leading-7">
                      {item.missingFacts.map((fact) => (
                        <li key={`${item.title}-${fact}`}>{fact}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="mt-2 text-sm leading-7">
                  <span className="font-medium">修改建议：</span>
                  {item.recommendation}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <ListBlock title="五、待补充事实" items={view.factualGaps} />
      <ListBlock title="六、待核实例外" items={view.exceptionsToVerify} />

      <section className="report-section">
        <h2>七、规范依据</h2>
        {view.applicableStandards.length === 0 && view.sources.length === 0 ? (
          <p>无</p>
        ) : (
          <div className="space-y-4 text-sm leading-7">
            {view.applicableStandards.length > 0 ? (
              <ol className="list-decimal space-y-3 pl-5">
                {view.applicableStandards.map((standard) => (
                  <li key={standard.title}>
                    <p className="font-medium">{standard.title}</p>
                    <p className="mt-1">{standard.description}</p>
                    {standard.citationIds.length > 0 ? (
                      <p className="mt-1 text-muted">
                        引用：
                        {standard.citationIds.map((id) => `[${id}]`).join("、")}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : null}
            {view.sources.length > 0 ? (
              <ol className="space-y-4">
                {view.sources.map((source) => (
                  <li key={source.sourceId} className="source-card">
                    <p className="font-medium">
                      [{source.sourceId}] {source.title}
                    </p>
                    {source.location ? (
                      <p className="mt-1 text-muted">位置：{source.location}</p>
                    ) : null}
                    <p className="mt-1 whitespace-pre-wrap">{source.content}</p>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        )}
      </section>

      <section className="report-section export-expanded-panel">
        <h2>八、人工复核情况</h2>
        <dl className="grid gap-2 text-sm leading-7">
          <div>
            <dt className="inline font-medium">当前复核状态：</dt>
            <dd className="inline">{view.humanReview.currentStatusLabel}</dd>
          </div>
          <div>
            <dt className="inline font-medium">当前复核意见：</dt>
            <dd className="inline whitespace-pre-wrap">
              {view.humanReview.currentComment}
            </dd>
          </div>
          <div>
            <dt className="inline font-medium">最近更新时间：</dt>
            <dd className="inline">{view.humanReview.updatedAtLabel}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-7 text-muted">
          {HUMAN_REVIEW_DISCLAIMER}
        </p>
      </section>

      <section className="report-section export-expanded-panel">
        <h2>九、人工复核记录</h2>
        {view.humanReview.showLegacyEventsNotice ? (
          <p className="text-sm leading-7 text-muted">
            该记录的早期人工复核操作未保存完整历史。
          </p>
        ) : null}
        {view.humanReview.events.length === 0 ? (
          <p className="text-sm leading-7">{view.humanReview.eventsEmptyLabel}</p>
        ) : (
          <ol className="space-y-4 text-sm leading-7">
            {view.humanReview.events.map((event) => (
              <li
                key={`${event.timeLabel}-${event.statusTransition}`}
                className="rounded-sm border border-border px-3 py-3"
              >
                <p className="text-xs text-muted">{event.timeLabel}</p>
                <p className="mt-1">
                  <span className="font-medium">状态：</span>
                  {event.statusTransition}
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  <span className="font-medium">意见：</span>
                  {event.comment}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="report-section export-expanded-panel">
        <h2>十、生成与规则版本</h2>
        {view.generationMeta.isLegacy ? (
          <p className="text-sm leading-7 text-muted">
            该记录生成于版本追踪功能上线前，暂无完整生成版本信息。
          </p>
        ) : (
          <dl className="space-y-2 text-sm leading-7">
            <div>
              <dt className="inline font-medium">结果结构版本：</dt>
              <dd className="inline">{view.generationMeta.resultSchemaVersion}</dd>
            </div>
            <div>
              <dt className="inline font-medium">提示词版本：</dt>
              <dd className="inline">{view.generationMeta.promptVersion}</dd>
            </div>
            <div>
              <dt className="inline font-medium">检索配置版本：</dt>
              <dd className="inline">{view.generationMeta.retrievalVersion}</dd>
            </div>
            <div>
              <dt className="inline font-medium">风险规则版本：</dt>
              <dd className="inline">{view.generationMeta.riskRuleVersion}</dd>
            </div>
            <div>
              <dt className="inline font-medium">审查模型：</dt>
              <dd className="inline">{view.generationMeta.modelLabel}</dd>
            </div>
            <div>
              <dt className="inline font-medium">向量模型：</dt>
              <dd className="inline">{view.generationMeta.embeddingLabel}</dd>
            </div>
            <div>
              <dt className="inline font-medium">检索来源：</dt>
              <dd className="inline">{view.generationMeta.retrievalLine}</dd>
            </div>
            <div>
              <dt className="inline font-medium">生成时间：</dt>
              <dd className="inline">{view.generationMeta.generatedAtLabel}</dd>
            </div>
          </dl>
        )}
      </section>

      <section className="report-section">
        <h2>十一、免责声明</h2>
        <p className="text-sm leading-7 text-muted">{view.disclaimer}</p>
      </section>
    </>
  );
}

/**
 * 打印版审查报告正文：无导航、无操作按钮；折叠区内容默认展开展示。
 */
export function ReviewPrintReport({ report }: Props) {
  const view = buildReviewExportView({
    policyName: report.policyName,
    issuingAuthority: report.issuingAuthority,
    taskCode: report.taskCode,
    reviewedAt: report.reviewedAt,
    answer: report.answer,
    sources: report.sources,
    humanReview: report.humanReview,
    humanReviewEvents: report.humanReviewEvents,
  });

  return (
    <article className="review-print-report mx-auto max-w-[210mm] bg-white px-8 py-10 text-foreground">
      <header className="mb-8 text-center">
        <h1 className="font-serif text-2xl font-semibold tracking-wide">
          {view.title}
        </h1>
      </header>
      <ExportReportBody view={view} />
    </article>
  );
}

export { buildReviewExportView };
