import type { HistoryRecord, HistoryStat } from "@/types/history";

export const HISTORY_PAGE_HINT =
  "当前页面使用本地演示数据，尚未连接真实数据库";

export const HISTORY_DETAIL_DISCLAIMER =
  "以上均为界面演示数据，不代表真实审查结果。";

export const HISTORY_STATS: readonly HistoryStat[] = [
  {
    id: "all",
    label: "全部任务",
    count: 8,
    description: "历史初步审查任务总量",
  },
  {
    id: "high-risk",
    label: "高风险任务",
    count: 3,
    description: "综合风险评级为较高的任务",
  },
  {
    id: "missing",
    label: "待补充资料",
    count: 2,
    description: "仍需补充事实后继续复核",
  },
  {
    id: "done",
    label: "已完成任务",
    count: 6,
    description: "已完成初步审查流程的任务",
  },
] as const;

const defaultMissingFacts = [
  "是否具有法律、行政法规依据或者经国务院批准",
  "是否允许符合条件的外地经营者平等申请",
  "是否设置实施期限和终止条件",
] as const;

export const DEMO_HISTORY_RECORDS: readonly HistoryRecord[] = [
  {
    id: "h1",
    taskId: "REV-2026-001",
    policyName: "某市产业扶持资金管理办法",
    authority: "某市人民政府",
    createdAt: "2026-07-15 14:30",
    status: "已完成",
    overallRisk: "较高",
    riskClauseCount: 1,
    missingFactCount: 3,
    policyType: "财政奖励",
    detail: {
      inScope: "属于审查范围",
      citationCount: 2,
      riskClauses: [
        {
          originalText:
            "对在本市注册、依法纳税并纳入本市统计范围的先进制造业企业给予产业扶持奖励",
          riskTypes: ["注册地差别待遇", "本地纳税条件", "统计关系条件"],
          riskLevel: "较高",
          reviewCategory: "影响生产经营成本",
        },
      ],
      missingFacts: defaultMissingFacts,
      conclusion:
        "该政策条款存在较高的公平竞争审查风险，现有材料不足以形成正式审查结论。",
      citations: ["公平竞争审查条例", "选择性财政奖励审查规则 R004"],
    },
  },
  {
    id: "h2",
    taskId: "REV-2026-002",
    policyName: "某区政府采购供应商管理办法",
    authority: "某区财政局",
    createdAt: "2026-07-14 10:20",
    status: "已完成",
    overallRisk: "较高",
    riskClauseCount: 2,
    missingFactCount: 1,
    policyType: "政府采购",
    detail: {
      inScope: "属于审查范围",
      citationCount: 2,
      riskClauses: [
        {
          originalText: "对本地区既往项目业绩给予额外加分。",
          riskTypes: ["本地业绩限制"],
          riskLevel: "较高",
          reviewCategory: "商品和要素自由流动",
        },
      ],
      missingFacts: ["评分标准是否对外地经营者设置实质障碍"],
      conclusion:
        "存在较高属地业绩限制风险，建议取消本地业绩加分后复核。现有材料不足以形成正式审查结论。",
      citations: ["公平竞争审查条例", "本地业绩加分审查规则 R003"],
    },
  },
  {
    id: "h3",
    taskId: "REV-2026-003",
    policyName: "新能源汽车产业招商奖励措施",
    authority: "某开发区管理委员会",
    createdAt: "2026-07-13 16:45",
    status: "待补充资料",
    overallRisk: "不确定",
    riskClauseCount: 2,
    missingFactCount: 4,
    policyType: "招商引资",
    detail: {
      inScope: "属于审查范围",
      citationCount: 1,
      riskClauses: [
        {
          originalText: "按地方经济贡献给予专项奖励，并限定本地纳税关系。",
          riskTypes: ["选择性财政奖励", "本地纳税条件"],
          riskLevel: "不确定",
          reviewCategory: "影响生产经营成本",
        },
      ],
      missingFacts: [
        "奖励措施是否具有上位法依据",
        "适用对象是否平等开放",
        "是否存在更小限制的替代方案",
        "是否设置实施期限与评估机制",
      ],
      conclusion:
        "现有材料不足，综合风险暂不确定，需补充必要性与例外分析材料后再判断。",
      citations: ["公平竞争审查条例"],
    },
  },
  {
    id: "h4",
    taskId: "REV-2026-004",
    policyName: "公共停车设施建设管理意见",
    authority: "某市住房和城乡建设局",
    createdAt: "2026-07-12 09:15",
    status: "已完成",
    overallRisk: "较低",
    riskClauseCount: 0,
    missingFactCount: 1,
    policyType: "行业管理",
    detail: {
      inScope: "属于审查范围",
      citationCount: 1,
      riskClauses: [],
      missingFacts: ["实施细则中是否另设经营者差别待遇条款"],
      conclusion:
        "现有文本未见明显差别待遇条款，综合风险较低，但仍建议跟踪配套细则。",
      citations: ["公平竞争审查条例"],
    },
  },
  {
    id: "h5",
    taskId: "REV-2026-005",
    policyName: "本地农产品优先采购实施方案",
    authority: "某县人民政府",
    createdAt: "2026-07-11 11:10",
    status: "审查失败",
    overallRisk: "未生成",
    riskClauseCount: 0,
    missingFactCount: 0,
    policyType: "政府采购",
    detail: {
      inScope: "未能完成范围判断",
      citationCount: 0,
      riskClauses: [],
      missingFacts: [],
      conclusion: "任务处理失败，未生成风险分析。请检查材料完整性后重新审查。",
      citations: [],
    },
  },
  {
    id: "h6",
    taskId: "REV-2026-006",
    policyName: "科技创新企业普惠奖励办法",
    authority: "某市科学技术局",
    createdAt: "2026-07-10 15:00",
    status: "处理中",
    overallRisk: "分析中",
    riskClauseCount: 0,
    missingFactCount: 0,
    policyType: "财政奖励",
    detail: {
      inScope: "分析中",
      citationCount: 0,
      riskClauses: [],
      missingFacts: [],
      conclusion: "任务仍在处理中，请稍后查看初步审查结果。",
      citations: [],
    },
  },
] as const;
