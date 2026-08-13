export type DeepSeekModel = "deepseek-v4-flash" | "deepseek-v4-pro";

export type DeepSeekErrorCode =
  | "DEEPSEEK_CONFIG_MISSING"
  | "DEEPSEEK_UNAUTHORIZED"
  | "DEEPSEEK_ACCESS_DENIED"
  | "DEEPSEEK_BALANCE_INSUFFICIENT"
  | "DEEPSEEK_RATE_LIMITED"
  | "DEEPSEEK_TIMEOUT"
  | "DEEPSEEK_NETWORK_ERROR"
  | "DEEPSEEK_MODEL_NOT_FOUND"
  | "DEEPSEEK_PROVIDER_ERROR"
  | "DEEPSEEK_INVALID_RESPONSE"
  | "DEEPSEEK_UNKNOWN_ERROR";

export type DeepSeekGenerateInput = {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  responseFormat?: "text" | "json_object";
  maxUserPromptLength?: number;
  temperature?: number;
};

export type DeepSeekGenerateResult = {
  text: string;
  model: string;
  tokenUsage: number | null;
  requestId: string | null;
};

export type DeepSeekHealthSuccess = {
  connected: true;
  provider: "DeepSeek";
  model: DeepSeekModel;
  checkedAt: string;
};

export type ModelCheckFailureCode =
  | DeepSeekErrorCode
  | "MODEL_CHECK_UNAUTHENTICATED";

export type DeepSeekHealthFailure = {
  connected: false;
  code: ModelCheckFailureCode;
  message: string;
  providerStatus?: number;
  providerCode?: string;
  requestId?: string;
};

export type DeepSeekHealthResult = DeepSeekHealthSuccess | DeepSeekHealthFailure;
