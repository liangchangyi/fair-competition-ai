import type { CaseItem, RegulationItem, RuleItem } from "@/types/knowledge";
import {
  StatusBadge,
  effectStatusTone,
  processStatusTone,
  riskLevelTone,
} from "./status-badge";

type KnowledgeDetailPanelProps =
  | {
      kind: "regulation";
      item: RegulationItem;
      onClose: () => void;
    }
  | {
      kind: "case";
      item: CaseItem;
      onClose: () => void;
    }
  | {
      kind: "rule";
      item: RuleItem;
      onClose: () => void;
    };

export function KnowledgeDetailPanel(props: KnowledgeDetailPanelProps) {
  return (
    <aside className="rounded-sm border border-border bg-surface px-4 py-4 sm:px-5">
      <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="text-xs tracking-wide text-muted">
            {props.kind === "regulation"
              ? "规范详情"
              : props.kind === "case"
                ? "案例详情"
                : "规则详情"}
          </p>
          <h3 className="mt-1 text-base font-semibold text-foreground">
            {props.kind === "rule" ? props.item.code + " " : ""}
            {props.item.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={props.onClose}
          className="rounded-sm border border-border px-2.5 py-1.5 text-xs text-muted hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          关闭
        </button>
      </div>

      {props.kind === "regulation" ? (
        <div className="space-y-3 text-sm leading-7 text-foreground">
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              label={props.item.effectStatus}
              tone={effectStatusTone(props.item.effectStatus)}
            />
            <StatusBadge
              label={props.item.processStatus}
              tone={processStatusTone(props.item.processStatus)}
            />
          </div>
          <p>文件类型：{props.item.fileType}</p>
          <p>制定机关：{props.item.authority}</p>
          <p>生效日期：{props.item.effectiveDate}</p>
          <p>条文数量：{props.item.articleCount}</p>
          <p>来源：{props.item.source}</p>
          <p>{props.item.detail.summary}</p>
          <p className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2 text-xs text-muted">
            {props.item.detail.notes}
          </p>
        </div>
      ) : null}

      {props.kind === "case" ? (
        <div className="space-y-3 text-sm leading-7 text-foreground">
          <p>发布机关：{props.item.publisher}</p>
          <p>政策类型：{props.item.policyType}</p>
          <p>风险类型：{props.item.riskType}</p>
          <p>处理结果：{props.item.result}</p>
          <DetailBlock title="问题条款" content={props.item.detail.problemClause} />
          <DetailBlock
            title="涉及审查标准"
            content={props.item.detail.reviewStandard}
          />
          <DetailBlock
            title="处理或整改结果"
            content={props.item.detail.rectification}
          />
          <DetailBlock
            title="可提炼的审查规则"
            content={props.item.detail.derivedRule}
          />
          <p
            role="note"
            className="rounded-sm border border-dashed border-border bg-[#f7f9fb] px-3 py-2 text-xs text-muted"
          >
            {props.item.sourceStatus === "演示数据，尚未核验"
              ? "界面演示数据，尚未进行真实案例来源核验，不得作为正式法律依据。"
              : "请结合官方来源核验后再引用本案例。"}
          </p>
        </div>
      ) : null}

      {props.kind === "rule" ? (
        <div className="space-y-3 text-sm leading-7 text-foreground">
          <div className="flex flex-wrap gap-2">
            <StatusBadge
              label={props.item.defaultRiskLevel}
              tone={riskLevelTone(props.item.defaultRiskLevel)}
            />
            <StatusBadge
              label={props.item.status}
              tone={processStatusTone(props.item.status)}
            />
          </div>
          <p>审查类别：{props.item.category}</p>
          <p>风险类型：{props.item.riskType}</p>
          <p>关键词：{props.item.keywords.join("、")}</p>
          <DetailBlock
            title="禁止或高风险行为"
            content={props.item.detail.prohibitedBehavior}
          />
          <DetailBlock
            title="适用条件"
            content={props.item.detail.applicableConditions}
          />
          <DetailBlock title="例外情形" content={props.item.detail.exceptions} />
          <DetailBlock
            title="需要核实的事实"
            content={props.item.detail.factsToVerify}
          />
          <DetailBlock
            title="修改建议模板"
            content={props.item.detail.suggestionTemplate}
          />
          <DetailBlock
            title="关联规范"
            content={props.item.detail.relatedRegulations}
          />
          <DetailBlock
            title="关联案例"
            content={props.item.detail.relatedCases}
          />
        </div>
      ) : null}
    </aside>
  );
}

function DetailBlock({
  title,
  content,
}: {
  title: string;
  content: string;
}) {
  return (
    <div className="rounded-sm border border-border bg-background px-3 py-3">
      <p className="text-xs text-muted">{title}</p>
      <p className="mt-1">{content}</p>
    </div>
  );
}
