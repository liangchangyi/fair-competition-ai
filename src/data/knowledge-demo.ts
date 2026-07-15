import type {
  CaseItem,
  KnowledgeStat,
  RegulationItem,
  RuleItem,
} from "@/types/knowledge";

export const KNOWLEDGE_STATS: readonly KnowledgeStat[] = [
  {
    id: "regulations",
    label: "现行规范",
    count: 5,
    description: "法律、行政法规、规章及规范文件",
  },
  {
    id: "cases",
    label: "官方案例",
    count: 10,
    description: "公开通报与整改类案例资料",
  },
  {
    id: "rules",
    label: "审查规则",
    count: 20,
    description: "人工整理的结构化审查规则",
  },
  {
    id: "pending",
    label: "待处理文件",
    count: 2,
    description: "待核验或待入库的演示文件",
  },
] as const;

export const DEMO_REGULATIONS: readonly RegulationItem[] = [
  {
    id: "reg-1",
    name: "中华人民共和国反垄断法",
    fileType: "法律",
    authority: "全国人民代表大会常务委员会",
    effectStatus: "现行有效",
    effectiveDate: "2022-08-01",
    articleCount: "70",
    processStatus: "已完成",
    source: "官方来源",
    detail: {
      summary:
        "反垄断法是维护市场竞争秩序的基础性法律，为公平竞争审查提供上位法依据。",
      notes: "演示条目。查阅具体条文时应以官方正式文本为准。",
    },
  },
  {
    id: "reg-2",
    name: "公平竞争审查条例",
    fileType: "行政法规",
    authority: "国务院",
    effectStatus: "现行有效",
    effectiveDate: "2024-08-01",
    articleCount: "27",
    processStatus: "已完成",
    source: "官方来源",
    detail: {
      summary:
        "条例明确政策措施不得含有影响经营主体公平参与市场竞争的不合理条件。",
      notes: "演示条目。效力状态与生效日期需以官方公布为准。",
    },
  },
  {
    id: "reg-3",
    name: "公平竞争审查条例实施办法",
    fileType: "部门规章",
    authority: "国家市场监督管理总局",
    effectStatus: "现行有效",
    effectiveDate: "2025-04-20",
    articleCount: "若干",
    processStatus: "已完成",
    source: "官方来源",
    detail: {
      summary: "实施办法细化公平竞争审查的工作程序、标准适用与监督要求。",
      notes: "演示条目。条文数量以正式文本为准。",
    },
  },
  {
    id: "reg-4",
    name: "招标投标领域公平竞争审查规则",
    fileType: "部门规范",
    authority: "相关主管部门",
    effectStatus: "现行有效",
    effectiveDate: "待核实",
    articleCount: "若干",
    processStatus: "待核验",
    source: "官方来源",
    detail: {
      summary: "针对招标投标领域限定本地业绩、设置不合理条件等情形的审查规则。",
      notes: "演示条目。生效日期与条文内容仍需进一步核验。",
    },
  },
  {
    id: "reg-5",
    name: "历史公平竞争审查制度文件",
    fileType: "历史文件",
    authority: "相关部门",
    effectStatus: "已废止",
    effectiveDate: "历史资料",
    articleCount: "若干",
    processStatus: "仅供历史研究",
    source: "官方来源",
    detail: {
      summary: "历史制度文件，可用于研究演变过程，不得作为现行法依据。",
      notes: "已废止。仅供历史研究，不得默认作为现行审查依据。",
    },
  },
] as const;

export const DEMO_CASES: readonly CaseItem[] = [
  {
    id: "case-1",
    name: "某地限定本地注册企业获得财政奖励案",
    publisher: "市场监管部门",
    policyType: "财政奖励",
    riskType: "注册地差别待遇",
    result: "已整改",
    publishedAt: "2025-01-15",
    sourceStatus: "官方公开",
    detail: {
      problemClause:
        "申请产业扶持资金的企业须在本地注册并持续经营一定年限。",
      reviewStandard: "市场准入和退出；影响生产经营成本",
      rectification: "删除本地注册作为申请必要条件，改为客观绩效标准。",
      derivedRule: "不得无正当依据将本地注册作为取得财政奖励的必要条件。",
    },
  },
  {
    id: "case-2",
    name: "某政府采购项目设置本地业绩加分案",
    publisher: "市场监管部门",
    policyType: "政府采购",
    riskType: "本地业绩限制",
    result: "已修改",
    publishedAt: "2024-11-20",
    sourceStatus: "官方公开",
    detail: {
      problemClause: "对本地区既往项目业绩给予额外加分。",
      reviewStandard: "商品和要素自由流动",
      rectification: "取消属地业绩加分，按统一评分标准评审。",
      derivedRule: "不得以本地业绩限制外地经营者平等参与采购竞争。",
    },
  },
  {
    id: "case-3",
    name: "某招商政策将地方经济贡献作为奖励条件案",
    publisher: "市场监管部门",
    policyType: "招商引资",
    riskType: "选择性财政奖励",
    result: "已清理",
    publishedAt: "2024-09-12",
    sourceStatus: "官方公开",
    detail: {
      problemClause: "按地方经济贡献比例给予专项奖励，且限定本地纳税关系。",
      reviewStandard: "影响生产经营成本",
      rectification: "清理属地贡献挂钩条款，改为公开透明的产业支持标准。",
      derivedRule: "不得无正当依据将地方经济贡献作为唯一奖励计算依据。",
    },
  },
] as const;

export const DEMO_RULES: readonly RuleItem[] = [
  {
    id: "rule-1",
    code: "R001",
    name: "本地注册条件审查规则",
    category: "市场准入和退出",
    riskType: "注册地差别待遇",
    defaultRiskLevel: "较高",
    keywords: ["本地注册", "注册地", "设立分支机构"],
    status: "已启用",
    detail: {
      prohibitedBehavior:
        "将经营者在特定区域注册作为获取政策支持或市场准入的必要条件。",
      applicableConditions: "涉及财政支持、准入许可、资格认定等政策措施。",
      exceptions: "具有法律、行政法规依据或者经国务院批准的情形需单独核实。",
      factsToVerify: "制定依据、适用对象、是否存在更小限制的替代方案。",
      suggestionTemplate: "删除属地注册必要条件，改为与政策目标客观关联的条件。",
      relatedRegulations: "公平竞争审查条例（演示关联）",
      relatedCases: "某地限定本地注册企业获得财政奖励案（演示关联）",
    },
  },
  {
    id: "rule-2",
    code: "R002",
    name: "本地纳税条件审查规则",
    category: "影响生产经营成本",
    riskType: "本地纳税条件",
    defaultRiskLevel: "较高",
    keywords: ["本地纳税", "地方经济贡献", "税收贡献"],
    status: "已启用",
    detail: {
      prohibitedBehavior:
        "将在本地纳税或地方经济贡献作为取得财政支持的必要条件或唯一依据。",
      applicableConditions: "财政奖励、补贴、返还等政策措施。",
      exceptions: "需核实是否存在明确上位法依据及必要性证明。",
      factsToVerify: "资金性质、适用对象是否开放、竞争影响评估材料。",
      suggestionTemplate: "避免将本地纳税额作为唯一计算依据，采用客观绩效指标。",
      relatedRegulations: "公平竞争审查条例（演示关联）",
      relatedCases: "某招商政策将地方经济贡献作为奖励条件案（演示关联）",
    },
  },
  {
    id: "rule-3",
    code: "R003",
    name: "本地业绩加分审查规则",
    category: "商品和要素自由流动",
    riskType: "地域业绩限制",
    defaultRiskLevel: "较高",
    keywords: ["本地业绩", "属地业绩", "本地区项目"],
    status: "已启用",
    detail: {
      prohibitedBehavior: "在招标投标或政府采购中对本地业绩设置加分或门槛。",
      applicableConditions: "招标投标、政府采购、特许经营等项目。",
      exceptions: "法律、行政法规另有规定的，需核验具体条款。",
      factsToVerify: "评分标准、是否排除外地经营者、项目特殊要求依据。",
      suggestionTemplate: "取消属地业绩加分，统一采用与履约能力相关的客观标准。",
      relatedRegulations: "招标投标领域公平竞争审查规则（演示关联）",
      relatedCases: "某政府采购项目设置本地业绩加分案（演示关联）",
    },
  },
  {
    id: "rule-4",
    code: "R004",
    name: "选择性财政奖励审查规则",
    category: "影响生产经营成本",
    riskType: "差异化财政支持",
    defaultRiskLevel: "不确定",
    keywords: ["专项奖励", "一企一策", "财政补贴"],
    status: "待完善",
    detail: {
      prohibitedBehavior:
        "无正当依据对特定经营者给予差异化财政奖励或一对一优惠安排。",
      applicableConditions: "专项奖励、产业扶持、招商优惠等政策。",
      exceptions: "需结合必要性、替代方案、实施期限与证明材料综合判断。",
      factsToVerify: "制定依据、公开程序、适用条件是否平等开放。",
      suggestionTemplate: "将支持条件改为客观可核验标准，并向符合条件经营者平等开放。",
      relatedRegulations: "公平竞争审查条例（演示关联）",
      relatedCases: "某招商政策将地方经济贡献作为奖励条件案（演示关联）",
    },
  },
] as const;

export const CASE_DEMO_DISCLAIMER =
  "以上案例均为界面演示数据，不是已经核验的真实案例。";

export const KNOWLEDGE_PAGE_HINT =
  "当前页面使用演示数据，尚未连接真实数据库";
