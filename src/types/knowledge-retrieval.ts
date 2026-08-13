import type { KnowledgeSearchErrorCode } from "@/types/knowledge-search";
import type { KnowledgeAnswerSource } from "@/types/knowledge-answer";

export type RetrievalBranchName = "core" | "original" | "local";

export type RetrievalBranchStatus =
  | "success_with_results"
  | "success_empty"
  | "failed"
  | "skipped";

export type RetrievalBranchReport = {
  branch: RetrievalBranchName;
  status: RetrievalBranchStatus;
  resultCount: number;
  safeErrorCode?:
    | KnowledgeSearchErrorCode
    | "BRANCH_QUERY_INVALID"
    | "REGION_DOCUMENT_PROBE_UNAVAILABLE";
  rpcCode?: string;
};

export type AnswerRetrievalSuccess = {
  kind: "success";
  sources: KnowledgeAnswerSource[];
  branches: RetrievalBranchReport[];
  partialDegraded: boolean;
};

export type AnswerRetrievalNoResults = {
  kind: "no_results";
  branches: RetrievalBranchReport[];
};

export type AnswerRetrievalFailed = {
  kind: "failed";
  branches: RetrievalBranchReport[];
  code?: "RETRIEVAL_DATA_UNAVAILABLE";
};

export type AnswerRetrievalOutcome =
  | AnswerRetrievalSuccess
  | AnswerRetrievalNoResults
  | AnswerRetrievalFailed;
