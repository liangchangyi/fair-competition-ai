import type {
  RetrievalSourceId,
  SettingsFormState,
  SettingsSectionId,
  SystemStatusDemo,
} from "@/types/settings";

export const SETTINGS_PAGE_HINT =
  "当前页面仅为静态配置界面，尚未连接真实服务";

export const SETTINGS_SECTIONS: readonly {
  id: SettingsSectionId;
  label: string;
}[] = [
  { id: "model", label: "模型配置" },
  { id: "retrieval", label: "知识检索" },
  { id: "output", label: "审查输出" },
  { id: "security", label: "数据安全" },
  { id: "status", label: "系统状态" },
] as const;

export const SOURCE_LABELS: Record<RetrievalSourceId, string> = {
  regulations: "现行法律、行政法规和规章",
  cases: "官方案例",
  rules: "人工审查规则",
  academic: "学术材料",
};

export const DEFAULT_DISCLAIMER =
  "本系统仅提供公平竞争审查研究辅助和初步风险识别，不构成具有法定效力的正式公平竞争审查结论。使用者应结合完整政策背景、制定依据、实施条件及相关事实进行人工复核。";

export const DEFAULT_SETTINGS: SettingsFormState = {
  model: {
    provider: "OpenAI",
    chatModel: "默认模型",
    embeddingModel: "默认Embedding模型",
    apiKeyStatus: "未配置",
    rigor: "高",
    detailLevel: "中等",
    maxCitations: 8,
    timeoutSeconds: 60,
  },
  retrieval: {
    scopes: {
      regulations: true,
      cases: true,
      rules: true,
      academic: false,
    },
    sourcePriority: ["regulations", "cases", "rules", "academic"],
    expiredFilePolicy: "默认排除失效文件",
    maxChunks: 10,
    maxPerSource: 4,
    minRelevance: 0.7,
    citationRequirements: {
      requireCitation: true,
      showFileName: true,
      showArticleOrRuleId: true,
      showEffectStatus: true,
      showExcerpt: true,
    },
  },
  output: {
    reportSections: {
      scope: true,
      overview: true,
      riskClauses: true,
      standards: true,
      competitionImpact: true,
      exceptions: true,
      missingFacts: true,
      suggestions: true,
      citations: true,
      conclusion: true,
    },
    conclusionMode: "审慎模式",
    missingFactHandling: {
      blockCertainConclusion: true,
      listMissingFacts: true,
      showExceptionBurden: true,
      remindManualVerify: true,
    },
    disclaimer: DEFAULT_DISCLAIMER,
  },
  security: {
    sensitiveReminders: {
      noStateSecrets: true,
      noTradeSecrets: true,
      noPersonalSensitive: true,
      noUnauthorizedClientData: true,
    },
    retentionPolicy: "仅保存审查结果，不保存原始文本",
    logging: {
      noApiKeyInLogs: true,
      noFullPolicyInLogs: true,
      minimizeUserIdentity: true,
      recordPromptVersion: true,
    },
  },
};

export const SYSTEM_STATUS_DEMO: SystemStatusDemo = {
  services: [
    { label: "前端应用", status: "正常" },
    { label: "数据库", status: "未连接" },
    { label: "模型API", status: "未连接" },
    { label: "Embedding服务", status: "未连接" },
    { label: "文件存储", status: "未连接" },
  ],
  versions: [
    { label: "应用版本", value: "V0.1 静态原型" },
    { label: "数据库版本", value: "未初始化" },
    { label: "提示词版本", value: "未初始化" },
    { label: "最后检查时间", value: "当前演示时间" },
  ],
  envChecks: [
    { name: "OPENAI_API_KEY", status: "未配置" },
    { name: "NEXT_PUBLIC_SUPABASE_URL", status: "未配置" },
    { name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", status: "未配置" },
    { name: "SUPABASE_SECRET_KEY", status: "未配置" },
  ],
};

export const UPLOAD_LIMITS = {
  formats: "TXT、Markdown",
  maxSize: "10MB",
  pdf: "暂不支持",
  word: "暂不支持",
} as const;

export const RISK_LEVELS = ["较低", "中等", "较高", "不确定"] as const;

export function cloneSettings(settings: SettingsFormState): SettingsFormState {
  return structuredClone(settings);
}

export function settingsEqual(
  left: SettingsFormState,
  right: SettingsFormState,
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
