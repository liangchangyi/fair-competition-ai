export type KnowledgeAnswerStatus =
  | "supported"
  | "insufficient_evidence"
  | "out_of_scope";

export type KnowledgeAnswerSection = {
  heading: string;
  content: string;
  citationIds: string[];
};

export type KnowledgeAnswerPayload = {
  status: KnowledgeAnswerStatus;
  summary: string;
  knownFacts: string[];
  legalIssues: string[];
  analysis: KnowledgeAnswerSection[];
  factualGaps: string[];
  riskNotes: string[];
  nextSteps: string[];
  citedSourceIds: string[];
};

export type KnowledgeAnswerSource = {
  sourceId: string;
  rank: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  documentType: string | null;
  issuingAuthority: string | null;
  validityStatus: string | null;
  sectionPath: string | null;
  articleNumber: string | null;
  paragraphNumber: string | null;
  content: string;
  similarity: number;
  sourceUrl: string | null;
  truncated: boolean;
  retrievalHitPaths: Array<
    "core_legal" | "original_question" | "local_supplement"
  >;
  retrievalHitLabels: string[];
};

export type KnowledgeAnswerMeta = {
  retrievedCount: number;
  usedSourceCount: number;
  citedSourceCount: number;
  embeddingModel: "text-embedding-v4";
  embeddingDimensions: 1024;
  generationProvider: "DeepSeek";
  generationModel: string | null;
  generatedAt: string;
  retrievalPartialDegraded?: boolean;
};

export type KnowledgeAnswerRequest = {
  question: string;
};

export type KnowledgeAnswerSuccess = {
  ok: true;
  answer: KnowledgeAnswerPayload;
  sources: KnowledgeAnswerSource[];
  meta: KnowledgeAnswerMeta;
};

export type KnowledgeAnswerErrorCode =
  | "ANSWER_UNAUTHENTICATED"
  | "ANSWER_QUESTION_EMPTY"
  | "ANSWER_QUESTION_TOO_SHORT"
  | "ANSWER_QUESTION_TOO_LONG"
  | "ANSWER_RETRIEVAL_FAILED"
  | "ANSWER_RETRIEVAL_DATA_UNAVAILABLE"
  | "ANSWER_STATS_DATA_UNAVAILABLE"
  | "ANSWER_NO_COMPLETED_EMBEDDINGS"
  | "ANSWER_NO_RELEVANT_SOURCES"
  | "ANSWER_MODEL_FAILED"
  | "ANSWER_INVALID_MODEL_OUTPUT"
  | "ANSWER_CITATION_VALIDATION_FAILED"
  | "ANSWER_PERMISSION_DENIED"
  | "ANSWER_UNKNOWN_ERROR";

export type KnowledgeAnswerError = {
  ok: false;
  code: KnowledgeAnswerErrorCode;
  message: string;
  sources?: KnowledgeAnswerSource[];
  meta?: Partial<KnowledgeAnswerMeta>;
};

export type KnowledgeAnswerResponse =
  | KnowledgeAnswerSuccess
  | KnowledgeAnswerError;

export const MIN_ANSWER_QUESTION_LENGTH = 2;
export const MAX_ANSWER_QUESTION_LENGTH = 1500;

export const ANSWER_MATCH_COUNT = 6;
export const ANSWER_MIN_SIMILARITY = 0.45;

export const ANSWER_DISCLAIMER =
  "本结果由知识库检索和模型生成，仅用于初步识别问题，不代替法定公平竞争审查程序、执法判断或正式法律意见。";

export const ANSWER_STATUS_LABELS: Record<KnowledgeAnswerStatus, string> = {
  supported: "有依据的初步分析",
  insufficient_evidence: "证据不足",
  out_of_scope: "超出当前知识库范围",
};
