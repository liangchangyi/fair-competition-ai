import type { Citation } from "@/types/citation";

export type PolicyExample = {
  title: string;
  authority: string;
  text: string;
};

export type ReviewProcessStep = {
  id: string;
  label: string;
};

export type ReviewSummaryStats = {
  overallRisk: string;
  riskClauseCount: number;
  missingFactCount: number;
  citationCount: number;
};

export type PolicyOverview = {
  authority: string;
  purpose: string;
  beneficiaries: string;
  instrument: string;
  duration: string;
};

export type RiskClause = {
  id: string;
  originalText: string;
  riskLevel: string;
  riskTypes: readonly string[];
  reviewCategory: string;
  analysis: string;
  caution: string;
};

export type ExceptionAnalysis = {
  content: string;
  status: string;
};

export const REVIEW_PROCESS_STEPS: readonly ReviewProcessStep[] = [
  { id: "step-1", label: "识别审查范围" },
  { id: "step-2", label: "提取风险条款" },
  { id: "step-3", label: "匹配规范与案例" },
  { id: "step-4", label: "生成初步分析" },
] as const;

export const DEMO_POLICY_EXAMPLE: PolicyExample = {
  title: "某市产业扶持资金管理办法",
  authority: "某市人民政府",
  text: "对在本市注册、依法纳税并纳入本市统计范围的先进制造业企业，按照其年度地方经济贡献的一定比例给予产业扶持奖励。申请企业应当在本市持续经营不少于五年，未满五年迁出的，应当退还已经取得的奖励资金。",
};

export const DEMO_REVIEW_SUMMARY: ReviewSummaryStats = {
  overallRisk: "较高",
  riskClauseCount: 1,
  missingFactCount: 3,
  citationCount: 2,
};

export const DEMO_REVIEW_DISCLAIMER =
  "当前结果为静态界面演示，不是本次任务的真实AI审查结果。";

export const DEMO_SCOPE = {
  content:
    "该政策由行政机关制定，涉及经营者取得产业扶持资金的条件和经营成本，属于需要进行公平竞争审查的政策措施。",
  status: "属于审查范围",
} as const;

export const DEMO_POLICY_OVERVIEW: PolicyOverview = {
  authority: "某市人民政府",
  purpose: "支持先进制造业发展",
  beneficiaries: "本市注册并纳税的先进制造业企业",
  instrument: "财政奖励",
  duration: "现有材料未明确",
};

export const DEMO_RISK_CLAUSE: RiskClause = {
  id: "risk-1",
  originalText:
    "对在本市注册、依法纳税并纳入本市统计范围的先进制造业企业，按照其年度地方经济贡献的一定比例给予产业扶持奖励。",
  riskLevel: "较高",
  riskTypes: [
    "注册地差别待遇",
    "本地纳税条件",
    "统计关系条件",
    "选择性财政奖励",
  ],
  reviewCategory: "影响生产经营成本",
  analysis:
    "该条款将本地注册、在本地纳税和纳入本地统计范围作为获得产业扶持资金的必要条件，可能使外地经营者或者未满足属地条件的经营者无法平等取得政策支持，并可能影响经营者跨区域设立、迁移和开展经营活动的自主决策。",
  caution:
    "仅凭该条款尚不能直接认定其违反公平竞争审查标准，还需核实是否具有法律、行政法规依据或者经国务院批准，以及奖励资金的性质、政策适用范围和竞争影响。",
};

export const DEMO_EXCEPTION_ANALYSIS: ExceptionAnalysis = {
  content:
    "现有材料仅说明政策目的为促进先进制造业发展，尚不足以证明必须通过限定注册地、纳税地和统计关系实现该目的。还需要分析是否存在对公平竞争影响更小的替代方案，并核实政策是否设置合理的实施期限、评估机制和终止条件。",
  status: "资料不足，暂不能确认适用",
};

export const DEMO_MISSING_FACTS: readonly string[] = [
  "该奖励措施是否具有法律、行政法规依据或者经国务院批准",
  "是否允许符合产业条件的外地经营者平等申请",
  "政策是否设置实施期限、定期评估和终止条件",
] as const;

export const DEMO_SUGGESTIONS: readonly string[] = [
  "删除将“在本市注册”作为申请奖励的绝对必要条件",
  "避免将本地纳税额或地方经济贡献作为唯一奖励计算依据",
  "将支持条件改为与技术创新、实际投资、就业贡献或项目绩效等具有客观关联的标准，并向符合条件的经营者平等开放",
] as const;

export const DEMO_REVIEW_CITATIONS: readonly Citation[] = [
  {
    id: "rc1",
    kind: "现行规范",
    name: "公平竞争审查条例",
    article: "示例条文",
    summary:
      "政策措施不得含有影响经营主体公平参与市场竞争的不合理条件",
    status: "现行有效",
  },
  {
    id: "rc2",
    kind: "审查规则",
    name: "选择性财政奖励审查规则",
    ruleId: "R004",
    summary:
      "不得无正当依据将注册地、纳税地或者统计关系作为取得财政奖励的必要条件",
  },
] as const;

export const DEMO_CONCLUSION =
  "该政策条款存在较高的公平竞争审查风险，建议在补充核实制定依据、政策必要性和替代方案后，对属地注册、纳税和统计关系条件进行调整。现有材料不足以形成正式审查结论。";
