export type RegulationCitation = {
  id: string;
  kind: "现行规范";
  name: string;
  article: string;
  summary: string;
  status: string;
};

export type RuleCitation = {
  id: string;
  kind: "审查规则";
  name: string;
  ruleId: string;
  summary: string;
};

export type Citation = RegulationCitation | RuleCitation;
