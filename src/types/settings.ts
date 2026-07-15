export type SettingsSectionId =
  | "model"
  | "retrieval"
  | "output"
  | "security"
  | "status";

export type ModelProvider = "OpenAI" | "其他兼容API" | "暂未配置";
export type ChatModelOption = "默认模型" | "高精度模型" | "低成本模型";
export type EmbeddingModelOption =
  | "默认Embedding模型"
  | "高维Embedding模型"
  | "暂未配置";
export type RigorLevel = "高" | "中" | "低";
export type DetailLevel = "详细" | "中等" | "简洁";

export type RetrievalSourceId =
  | "regulations"
  | "cases"
  | "rules"
  | "academic";

export type ExpiredFilePolicy =
  | "默认排除失效文件"
  | "仅在历史法律问题中检索"
  | "允许全部检索";

export type ConclusionMode = "审慎模式" | "一般模式";

export type RetentionPolicy =
  | "仅保存审查结果，不保存原始文本"
  | "保存原始文本和审查结果"
  | "不保存任何审查记录";

export type ModelSettings = {
  provider: ModelProvider;
  chatModel: ChatModelOption;
  embeddingModel: EmbeddingModelOption;
  apiKeyStatus: "未配置" | "已配置";
  rigor: RigorLevel;
  detailLevel: DetailLevel;
  maxCitations: number;
  timeoutSeconds: number;
};

export type RetrievalSettings = {
  scopes: {
    regulations: boolean;
    cases: boolean;
    rules: boolean;
    academic: boolean;
  };
  sourcePriority: readonly RetrievalSourceId[];
  expiredFilePolicy: ExpiredFilePolicy;
  maxChunks: number;
  maxPerSource: number;
  minRelevance: number;
  citationRequirements: {
    requireCitation: boolean;
    showFileName: boolean;
    showArticleOrRuleId: boolean;
    showEffectStatus: boolean;
    showExcerpt: boolean;
  };
};

export type OutputSettings = {
  reportSections: {
    scope: boolean;
    overview: boolean;
    riskClauses: boolean;
    standards: boolean;
    competitionImpact: boolean;
    exceptions: boolean;
    missingFacts: boolean;
    suggestions: boolean;
    citations: boolean;
    conclusion: boolean;
  };
  conclusionMode: ConclusionMode;
  missingFactHandling: {
    blockCertainConclusion: boolean;
    listMissingFacts: boolean;
    showExceptionBurden: boolean;
    remindManualVerify: boolean;
  };
  disclaimer: string;
};

export type SecuritySettings = {
  sensitiveReminders: {
    noStateSecrets: boolean;
    noTradeSecrets: boolean;
    noPersonalSensitive: boolean;
    noUnauthorizedClientData: boolean;
  };
  retentionPolicy: RetentionPolicy;
  logging: {
    noApiKeyInLogs: boolean;
    noFullPolicyInLogs: boolean;
    minimizeUserIdentity: boolean;
    recordPromptVersion: boolean;
  };
};

export type SettingsFormState = {
  model: ModelSettings;
  retrieval: RetrievalSettings;
  output: OutputSettings;
  security: SecuritySettings;
};

export type SystemServiceStatus = {
  label: string;
  status: string;
};

export type EnvCheckItem = {
  name: string;
  status: string;
};

export type SystemStatusDemo = {
  services: readonly SystemServiceStatus[];
  versions: readonly { label: string; value: string }[];
  envChecks: readonly EnvCheckItem[];
};
