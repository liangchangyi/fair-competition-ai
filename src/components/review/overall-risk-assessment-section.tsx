"use client";

import { useId, useState } from "react";
import {
  buildRiskAssessmentBasisView,
  LEGACY_RISK_ASSESSMENT_NOTICE,
  RISK_ASSESSMENT_DISCLAIMER,
} from "@/lib/review/explain-overall-risk";
import { RISK_RULE_VERSION } from "@/lib/review/risk-rule-version";
import type { PolicyReviewPayload } from "@/types/policy-review";

type Props = {
  answer: PolicyReviewPayload;
};

/**
 * AI初步风险提示 + 可展开的服务器计算依据。
 */
export function OverallRiskAssessmentSection({ answer }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const basis = buildRiskAssessmentBasisView(answer);

  return (
    <section className="min-w-0">
      <h3 className="text-sm font-semibold">AI初步风险提示</h3>
      <p className="mt-1 text-xs leading-6 text-muted">
        {RISK_ASSESSMENT_DISCLAIMER}
      </p>
      <p className="mt-2 break-words text-sm font-medium text-foreground">
        {basis.currentPrompt}
      </p>

      {basis.isLegacy ? (
        <p className="mt-2 break-words text-xs leading-6 text-muted">
          {LEGACY_RISK_ASSESSMENT_NOTICE}
        </p>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
            className="mt-3 rounded-sm text-sm text-accent underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {open ? "收起判断依据" : "查看判断依据"}
          </button>
          {open ? (
            <div
              id={panelId}
              className="mt-3 min-w-0 space-y-4 break-words rounded-sm border border-border bg-[#f7f9fb] px-4 py-3 text-sm leading-7"
            >
              <div>
                <h4 className="text-xs font-semibold tracking-wide text-muted">
                  当前风险提示
                </h4>
                <p className="mt-1 text-foreground">{basis.currentPrompt}</p>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-muted">
                  判断依据
                </h4>
                <p className="mt-1 text-foreground">{basis.reasonExplanation}</p>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-muted">
                  风险事项
                </h4>
                <p className="mt-1 text-foreground">{basis.riskCountsLine}</p>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-muted">
                  其他需要核实
                </h4>
                <p className="mt-1 text-foreground">{basis.verificationLine}</p>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-muted">
                  规则版本
                </h4>
                <p className="mt-1 text-foreground">{basis.ruleVersion}</p>
                {basis.ruleVersion !== RISK_RULE_VERSION ? (
                  <p className="mt-1 text-xs text-muted">
                    当前系统规则版本为 {RISK_RULE_VERSION}；本条记录按保存时的版本解释。
                  </p>
                ) : null}
              </div>

              {!basis.countsConsistent ? (
                <p className="text-xs text-muted">
                  本条记录的风险计数与展示依据存在差异，请以风险事项列表为准，并建议人工复核。
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
