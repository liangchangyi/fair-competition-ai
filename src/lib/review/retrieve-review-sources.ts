import "server-only";

import {
  KnowledgeSearchServiceError,
  searchKnowledgeChunks,
} from "@/lib/knowledge/semantic-search";
import { logKnowledgeRetrieval } from "@/lib/knowledge/knowledge-retrieval-log";
import { REVIEW_RETRIEVAL_DATA_UNAVAILABLE_MESSAGE } from "@/lib/knowledge/knowledge-retrieval-query-names";
import type { EmbeddingServiceError } from "@/lib/embedding/errors";
import {
  mapEmbeddingErrorToReviewFailure,
  type ReviewExternalFailure,
} from "@/lib/review/map-review-external-errors";
import type { PolicyReviewQuery } from "@/lib/review/build-review-queries";
import {
  REVIEW_FINAL_SOURCE_COUNT,
  REVIEW_MATCH_COUNT,
  REVIEW_MIN_SIMILARITY,
  REVIEW_SOURCE_CONTENT_MAX,
} from "@/lib/review/review-retrieval-config";
import type { KnowledgeSearchResult } from "@/types/knowledge-search";
import type { PolicyReviewSource } from "@/types/policy-review";

export {
  REVIEW_FINAL_SOURCE_COUNT,
  REVIEW_MATCH_COUNT,
  REVIEW_MIN_SIMILARITY,
  REVIEW_SOURCE_CONTENT_MAX,
} from "@/lib/review/review-retrieval-config";

type BranchStatus =
  | "success_with_results"
  | "success_empty"
  | "failed"
  | "skipped";

type BranchReport = {
  queryId: string;
  status: BranchStatus;
  resultCount: number;
  safeErrorCode?: string;
  embeddingError?: EmbeddingServiceError;
};

type MergedCandidate = KnowledgeSearchResult & {
  hitCount: number;
  bestSimilarity: number;
};

function truncateSourceContent(content: string): {
  content: string;
  truncated: boolean;
} {
  const trimmed = content.replace(/\0/g, "").trim();
  if (trimmed.length <= REVIEW_SOURCE_CONTENT_MAX) {
    return { content: trimmed, truncated: false };
  }

  const suffix = "【来源因长度限制已节选】";
  const sliceLength = REVIEW_SOURCE_CONTENT_MAX - suffix.length;
  const slice = trimmed.slice(0, sliceLength);
  const breakAt = Math.max(
    slice.lastIndexOf("。"),
    slice.lastIndexOf("\n"),
    slice.lastIndexOf("；"),
  );
  const cutAt =
    breakAt >= Math.floor(sliceLength * 0.5) ? breakAt + 1 : sliceLength;

  return {
    content: `${slice.slice(0, cutAt).trimEnd()}${suffix}`,
    truncated: true,
  };
}

function getAuthorityTier(result: KnowledgeSearchResult): number {
  const authority = `${result.issuingAuthority ?? ""}${result.documentTitle}`;
  const docType = result.documentType ?? "";
  const isLocal =
    /(?:省|市|区|县|自治区).{0,6}(?:人民政府|人大|政府)/.test(authority);
  const isNational =
    /国务院|全国人民代表大会|全国人大常委会|国家市场监督管理|国家发展改革/.test(
      authority,
    ) ||
    (/法律|行政法规|条例/.test(docType) && !isLocal);

  if (isNational) return 3;
  if (isLocal) return 1;
  return 2;
}

function getValidityScore(status: string | null): number {
  switch (status) {
    case "effective":
      return 3;
    case "pending_verification":
      return 2;
    default:
      return 1;
  }
}

function compareCandidates(left: MergedCandidate, right: MergedCandidate): number {
  const authorityDiff = getAuthorityTier(right) - getAuthorityTier(left);
  if (authorityDiff !== 0) return authorityDiff;

  const validityDiff =
    getValidityScore(right.validityStatus) - getValidityScore(left.validityStatus);
  if (validityDiff !== 0) return validityDiff;

  const hitDiff = right.hitCount - left.hitCount;
  if (hitDiff !== 0) return hitDiff;

  return right.bestSimilarity - left.bestSimilarity;
}

function mergeResults(
  batches: KnowledgeSearchResult[][],
): MergedCandidate[] {
  const byChunkId = new Map<string, MergedCandidate>();

  for (const batch of batches) {
    for (const result of batch) {
      const existing = byChunkId.get(result.chunkId);
      if (!existing) {
        byChunkId.set(result.chunkId, {
          ...result,
          hitCount: 1,
          bestSimilarity: result.similarity,
        });
        continue;
      }

      const bestSimilarity = Math.max(existing.bestSimilarity, result.similarity);
      const preferred =
        result.similarity >= existing.bestSimilarity ? result : existing;

      byChunkId.set(result.chunkId, {
        ...preferred,
        hitCount: existing.hitCount + 1,
        bestSimilarity,
        similarity: bestSimilarity,
      });
    }
  }

  return [...byChunkId.values()];
}

function toSources(candidates: MergedCandidate[]): PolicyReviewSource[] {
  return candidates.map((candidate, index) => {
    const { content, truncated } = truncateSourceContent(candidate.content);
    return {
      sourceId: `S${index + 1}`,
      rank: index + 1,
      chunkId: candidate.chunkId,
      documentId: candidate.documentId,
      documentTitle: candidate.documentTitle,
      documentType: candidate.documentType,
      issuingAuthority: candidate.issuingAuthority,
      validityStatus: candidate.validityStatus,
      sectionPath: candidate.sectionPath ?? candidate.sectionTitle,
      articleNumber: candidate.articleNumber,
      paragraphNumber: candidate.paragraphNumber,
      content,
      similarity: candidate.bestSimilarity,
      sourceUrl: candidate.sourceUrl,
      truncated,
    };
  });
}

async function runBranch(
  query: PolicyReviewQuery,
): Promise<{ report: BranchReport; results: KnowledgeSearchResult[] }> {
  try {
    const response = await searchKnowledgeChunks({
      query: query.text,
      matchCount: REVIEW_MATCH_COUNT,
      minSimilarity: REVIEW_MIN_SIMILARITY,
      filters: { includeRepealed: false },
      maxQueryLength: 1_000,
    });

    return {
      report: {
        queryId: query.id,
        status:
          response.results.length > 0
            ? "success_with_results"
            : "success_empty",
        resultCount: response.results.length,
      },
      results: response.results,
    };
  } catch (error: unknown) {
    if (error instanceof KnowledgeSearchServiceError) {
      return {
        report: {
          queryId: query.id,
          status: "failed",
          resultCount: 0,
          safeErrorCode: error.code,
          embeddingError: error.embeddingError,
        },
        results: [],
      };
    }
    const code = "SEARCH_UNKNOWN_ERROR";
    return {
      report: {
        queryId: query.id,
        status: "failed",
        resultCount: 0,
        safeErrorCode: code,
      },
      results: [],
    };
  }
}

function retrievalDataUnavailableFailure(): ReviewExternalFailure {
  return {
    code: "REVIEW_RETRIEVAL_DATA_UNAVAILABLE",
    message: REVIEW_RETRIEVAL_DATA_UNAVAILABLE_MESSAGE,
    status: 503,
  };
}

export type ReviewRetrievalOutcome =
  | {
      kind: "success";
      sources: PolicyReviewSource[];
      retrievedCount: number;
      branches: BranchReport[];
      partialDegraded: boolean;
    }
  | {
      kind: "no_results";
      branches: BranchReport[];
    }
  | {
      kind: "failed";
      branches: BranchReport[];
      failure: ReviewExternalFailure;
    };

export async function retrieveReviewSources(
  queries: PolicyReviewQuery[],
): Promise<ReviewRetrievalOutcome> {
  const startedAt = performance.now();

  if (queries.length === 0) {
    return {
      kind: "failed",
      branches: [],
      failure: retrievalDataUnavailableFailure(),
    };
  }

  const settled = await Promise.all(queries.map((query) => runBranch(query)));
  const branches = settled.map((item) => item.report);
  const resultBatches = settled.map((item) => item.results);

  console.error(
    [
      "operation=policy-review-retrieval",
      ...branches.map(
        (branch) =>
          `${branch.queryId}=${branch.status}:${branch.resultCount}`,
      ),
    ].join(" "),
  );

  const hasResults = branches.some((branch) => branch.resultCount > 0);
  const successful = branches.filter(
    (branch) =>
      branch.status === "success_with_results" ||
      branch.status === "success_empty",
  );
  const failed = branches.filter((branch) => branch.status === "failed");
  const durationMs = Math.round(performance.now() - startedAt);

  if (hasResults) {
    const merged = mergeResults(resultBatches);
    const ranked = [...merged]
      .sort(compareCandidates)
      .slice(0, REVIEW_FINAL_SOURCE_COUNT);
    const sources = toSources(ranked);
    const partialDegraded = failed.length > 0;
    logKnowledgeRetrieval({
      status: partialDegraded ? "partial-degraded" : "success",
      durationMs,
      branchCount: branches.length,
      failedBranchCount: failed.length,
      resultCount: sources.length,
    });
    return {
      kind: "success",
      sources,
      retrievedCount: merged.length,
      branches,
      partialDegraded,
    };
  }

  // 无命中且存在失败：不得当作 no_results / 证据不足
  if (failed.length > 0) {
    const onlyEmbeddingFailures = failed.every(
      (branch) => branch.safeErrorCode === "SEARCH_EMBEDDING_FAILED",
    );
    const embeddingError = settled
      .map((item) => item.report.embeddingError)
      .find((error) => error !== undefined);

    if (onlyEmbeddingFailures && embeddingError) {
      logKnowledgeRetrieval({
        status: "data-unavailable",
        durationMs,
        branchCount: branches.length,
        failedBranchCount: failed.length,
        resultCount: 0,
        errorCode: "REVIEW_EMBEDDING_FAILURE",
      });
      return {
        kind: "failed",
        branches,
        failure: mapEmbeddingErrorToReviewFailure(embeddingError),
      };
    }

    logKnowledgeRetrieval({
      status: "data-unavailable",
      durationMs,
      branchCount: branches.length,
      failedBranchCount: failed.length,
      resultCount: 0,
      errorCode: "REVIEW_RETRIEVAL_DATA_UNAVAILABLE",
    });
    return {
      kind: "failed",
      branches,
      failure: retrievalDataUnavailableFailure(),
    };
  }

  if (successful.length > 0) {
    logKnowledgeRetrieval({
      status: "no-results",
      durationMs,
      branchCount: branches.length,
      failedBranchCount: 0,
      resultCount: 0,
    });
    return { kind: "no_results", branches };
  }

  logKnowledgeRetrieval({
    status: "data-unavailable",
    durationMs,
    branchCount: branches.length,
    failedBranchCount: failed.length,
    resultCount: 0,
    errorCode: "REVIEW_RETRIEVAL_DATA_UNAVAILABLE",
  });
  return {
    kind: "failed",
    branches,
    failure: retrievalDataUnavailableFailure(),
  };
}
