import "server-only";

import {
  mergeRetrievalResults,
  rankMergedRetrievalResults,
} from "@/lib/knowledge/merge-retrieval-results";
import { probeKnowledgeBaseRegionDocuments } from "@/lib/knowledge/region-document-probe";
import { buildAnswerSources } from "@/lib/knowledge/answer-context";
import {
  buildLegalRetrievalQueries,
  type LegalRetrievalQueries,
} from "@/lib/knowledge/retrieval-query-normalizer";
import {
  KnowledgeSearchServiceError,
  searchKnowledgeChunks,
} from "@/lib/knowledge/semantic-search";
import { logKnowledgeRetrieval } from "@/lib/knowledge/knowledge-retrieval-log";
import { MAX_ANSWER_QUESTION_LENGTH } from "@/types/knowledge-answer";
import type { KnowledgeSearchResult } from "@/types/knowledge-search";
import type {
  AnswerRetrievalOutcome,
  RetrievalBranchName,
  RetrievalBranchReport,
  RetrievalBranchStatus,
} from "@/types/knowledge-retrieval";
import type { RetrievalHitPath } from "@/lib/knowledge/retrieval-query-normalizer";

type RegionProbeStatus = "success" | "unavailable" | "skipped";

type LocalSupplementDecision =
  | { kind: "run"; regionProbeStatus: RegionProbeStatus }
  | { kind: "skip"; regionProbeStatus: RegionProbeStatus }
  | { kind: "fail"; regionProbeStatus: "unavailable" };

export const ANSWER_RETRIEVAL_MIN_SIMILARITY = 0.4;
export const ANSWER_CORE_MATCH_COUNT = 8;
export const ANSWER_ORIGINAL_MATCH_COUNT = 6;
export const ANSWER_LOCAL_MATCH_COUNT = 6;
export const ANSWER_FINAL_SOURCE_COUNT = 6;

const BRANCH_TO_HIT_PATH: Record<RetrievalBranchName, RetrievalHitPath> = {
  core: "core_legal",
  original: "original_question",
  local: "local_supplement",
};

function isValidBranchQuery(query: string, maxLength: number): boolean {
  const trimmed = query.trim();
  return trimmed.length >= 2 && trimmed.length <= maxLength;
}

async function runRetrievalPass(input: {
  query: string;
  matchCount: number;
  maxQueryLength: number;
}): Promise<KnowledgeSearchResult[]> {
  const result = await searchKnowledgeChunks({
    query: input.query,
    matchCount: input.matchCount,
    minSimilarity: ANSWER_RETRIEVAL_MIN_SIMILARITY,
    filters: {
      includeRepealed: false,
    },
    maxQueryLength: input.maxQueryLength,
  });

  return result.results;
}

function mapBranchFailure(error: unknown): {
  safeErrorCode: RetrievalBranchReport["safeErrorCode"];
  rpcCode?: string;
} {
  if (error instanceof KnowledgeSearchServiceError) {
    return {
      safeErrorCode: error.code,
      rpcCode: error.rpcCode,
    };
  }

  return {
    safeErrorCode: "SEARCH_UNKNOWN_ERROR",
  };
}

async function executeRetrievalBranch(input: {
  branch: RetrievalBranchName;
  query: string | null;
  matchCount: number;
  maxQueryLength: number;
}): Promise<{
  report: RetrievalBranchReport;
  results: KnowledgeSearchResult[];
  hitPath: RetrievalHitPath;
}> {
  const hitPath = BRANCH_TO_HIT_PATH[input.branch];

  if (input.query === null) {
    return {
      report: {
        branch: input.branch,
        status: "skipped",
        resultCount: 0,
      },
      results: [],
      hitPath,
    };
  }

  if (!isValidBranchQuery(input.query, input.maxQueryLength)) {
    return {
      report: {
        branch: input.branch,
        status: "skipped",
        resultCount: 0,
        safeErrorCode: "BRANCH_QUERY_INVALID",
      },
      results: [],
      hitPath,
    };
  }

  try {
    const results = await runRetrievalPass({
      query: input.query,
      matchCount: input.matchCount,
      maxQueryLength: input.maxQueryLength,
    });

    const status: RetrievalBranchStatus =
      results.length > 0 ? "success_with_results" : "success_empty";

    return {
      report: {
        branch: input.branch,
        status,
        resultCount: results.length,
      },
      results,
      hitPath,
    };
  } catch (error: unknown) {
    const failure = mapBranchFailure(error);
    return {
      report: {
        branch: input.branch,
        status: "failed",
        resultCount: 0,
        safeErrorCode: failure.safeErrorCode,
        rpcCode: failure.rpcCode,
      },
      results: [],
      hitPath,
    };
  }
}

function logRetrievalBranches(
  branches: RetrievalBranchReport[],
  mergedCount: number,
): void {
  const parts = branches.flatMap((branch) => {
    const entries = [
      `${branch.branch}=${branch.status}`,
      `${branch.branch}Count=${branch.resultCount}`,
    ];
    return entries;
  });

  console.error(
    [
      "operation=knowledge-answer-retrieval",
      ...parts,
      `mergedCount=${mergedCount}`,
    ].join(" "),
  );
}

function logRetrievalBranchFailure(branch: RetrievalBranchReport): void {
  console.error(
    [
      "operation=knowledge-answer-retrieval",
      `branch=${branch.branch}`,
      `status=${branch.status}`,
      `code=${branch.safeErrorCode ?? "UNKNOWN"}`,
      branch.rpcCode ? `rpcCode=${branch.rpcCode}` : null,
    ]
      .filter(Boolean)
      .join(" "),
  );
}

async function decideLocalSupplement(
  queries: LegalRetrievalQueries,
): Promise<LocalSupplementDecision> {
  if (queries.jurisdictionSpecificRequest) {
    return queries.supplementalLocalQuery !== null
      ? { kind: "run", regionProbeStatus: "skipped" }
      : { kind: "skip", regionProbeStatus: "skipped" };
  }

  if (!queries.detectedRegion || !queries.supplementalLocalQuery) {
    return { kind: "skip", regionProbeStatus: "skipped" };
  }

  const probe = await probeKnowledgeBaseRegionDocuments(queries.detectedRegion);
  if (!probe.ok) {
    return { kind: "fail", regionProbeStatus: "unavailable" };
  }

  if (probe.hasDocuments) {
    return { kind: "run", regionProbeStatus: "success" };
  }

  return { kind: "skip", regionProbeStatus: "success" };
}

function buildLocalProbeFailureBranch(): {
  report: RetrievalBranchReport;
  results: KnowledgeSearchResult[];
  hitPath: RetrievalHitPath;
} {
  return {
    report: {
      branch: "local",
      status: "failed",
      resultCount: 0,
      safeErrorCode: "REGION_DOCUMENT_PROBE_UNAVAILABLE",
    },
    results: [],
    hitPath: "local_supplement",
  };
}

export async function retrieveMergedAnswerSources(input: {
  question: string;
}): Promise<AnswerRetrievalOutcome> {
  const startedAt = performance.now();
  const queries = buildLegalRetrievalQueries({
    originalQuestion: input.question,
  });

  const coreBranch = await executeRetrievalBranch({
    branch: "core",
    query: queries.coreLegalQuery,
    matchCount: ANSWER_CORE_MATCH_COUNT,
    maxQueryLength: MAX_ANSWER_QUESTION_LENGTH,
  });

  const originalBranch = await executeRetrievalBranch({
    branch: "original",
    query: queries.originalQuestion,
    matchCount: ANSWER_ORIGINAL_MATCH_COUNT,
    maxQueryLength: MAX_ANSWER_QUESTION_LENGTH,
  });

  const localDecision = await decideLocalSupplement(queries);
  const localBranch =
    localDecision.kind === "fail"
      ? buildLocalProbeFailureBranch()
      : await executeRetrievalBranch({
          branch: "local",
          query:
            localDecision.kind === "run"
              ? queries.supplementalLocalQuery
              : null,
          matchCount: ANSWER_LOCAL_MATCH_COUNT,
          maxQueryLength: MAX_ANSWER_QUESTION_LENGTH,
        });

  const regionProbeStatus = localDecision.regionProbeStatus;

  const branches = [
    coreBranch.report,
    originalBranch.report,
    localBranch.report,
  ];

  for (const branch of branches) {
    if (branch.status === "failed") {
      logRetrievalBranchFailure(branch);
    }
  }

  const executedBranches = branches.filter(
    (branch) => branch.status !== "skipped",
  );
  const successfulBranches = executedBranches.filter(
    (branch) =>
      branch.status === "success_with_results" ||
      branch.status === "success_empty",
  );
  const failedBranches = executedBranches.filter(
    (branch) => branch.status === "failed",
  );
  const hasResults = branches.some((branch) => branch.resultCount > 0);
  const durationMs = Math.round(performance.now() - startedAt);

  const batches = [
    { path: coreBranch.hitPath, results: coreBranch.results },
    { path: originalBranch.hitPath, results: originalBranch.results },
    { path: localBranch.hitPath, results: localBranch.results },
  ].filter((batch) => batch.results.length > 0);

  if (hasResults) {
    const merged = mergeRetrievalResults(batches);
    const ranked = rankMergedRetrievalResults(merged, ANSWER_FINAL_SOURCE_COUNT);
    const sources = buildAnswerSources(ranked);
    const partialDegraded = failedBranches.length > 0;

    logRetrievalBranches(branches, sources.length);
    logKnowledgeRetrieval({
      status: partialDegraded ? "partial-degraded" : "success",
      durationMs,
      branchCount: executedBranches.length,
      failedBranchCount: failedBranches.length,
      resultCount: sources.length,
      regionProbeStatus,
      partialDegraded,
    });

    return {
      kind: "success",
      sources,
      branches,
      partialDegraded,
    };
  }

  logRetrievalBranches(branches, 0);

  // 无命中且存在失败分支：不得当作 no_results（含 failed+empty）
  if (failedBranches.length > 0) {
    logKnowledgeRetrieval({
      status: "data-unavailable",
      durationMs,
      branchCount: executedBranches.length,
      failedBranchCount: failedBranches.length,
      resultCount: 0,
      errorCode: "RETRIEVAL_DATA_UNAVAILABLE",
      regionProbeStatus,
      partialDegraded: false,
    });
    return {
      kind: "failed",
      branches,
      code: "RETRIEVAL_DATA_UNAVAILABLE",
    };
  }

  if (successfulBranches.length > 0) {
    logKnowledgeRetrieval({
      status: "no-results",
      durationMs,
      branchCount: executedBranches.length,
      failedBranchCount: 0,
      resultCount: 0,
      regionProbeStatus,
      partialDegraded: false,
    });
    return {
      kind: "no_results",
      branches,
    };
  }

  logKnowledgeRetrieval({
    status: "data-unavailable",
    durationMs,
    branchCount: executedBranches.length,
    failedBranchCount: failedBranches.length,
    resultCount: 0,
    errorCode: "RETRIEVAL_DATA_UNAVAILABLE",
    regionProbeStatus,
    partialDegraded: false,
  });
  return {
    kind: "failed",
    branches,
    code: "RETRIEVAL_DATA_UNAVAILABLE",
  };
}

export type { LegalRetrievalQueries };
