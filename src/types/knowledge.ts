export type KnowledgeTab = "regulations" | "cases" | "rules";

export type RegulationItem = {
  id: string;
  name: string;
  fileType: string;
  authority: string;
  effectStatus: string;
  effectiveDate: string;
  articleCount: string;
  processStatus: string;
  source: string;
  detail: {
    summary: string;
    notes: string;
  };
};

export type CaseItem = {
  id: string;
  name: string;
  publisher: string;
  policyType: string;
  riskType: string;
  result: string;
  publishedAt: string;
  sourceStatus: string;
  detail: {
    problemClause: string;
    reviewStandard: string;
    rectification: string;
    derivedRule: string;
  };
};

export type RuleItem = {
  id: string;
  code: string;
  name: string;
  category: string;
  riskType: string;
  defaultRiskLevel: string;
  keywords: readonly string[];
  status: string;
  detail: {
    prohibitedBehavior: string;
    applicableConditions: string;
    exceptions: string;
    factsToVerify: string;
    suggestionTemplate: string;
    relatedRegulations: string;
    relatedCases: string;
  };
};

export type KnowledgeStat = {
  id: string;
  label: string;
  count: number;
  description: string;
};
