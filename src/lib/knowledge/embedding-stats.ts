import "server-only";

import {
  KNOWLEDGE_RETRIEVAL_QUERY_NAMES,
  KNOWLEDGE_STATS_UNAVAILABLE_MESSAGE,
} from "@/lib/knowledge/knowledge-retrieval-query-names";
import { logKnowledgeEmbeddingStats } from "@/lib/knowledge/knowledge-retrieval-log";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import { createClient } from "@/lib/supabase/server";
import type { EmbeddingGenerationStats } from "@/types/embedding-generation";

export type EmbeddingGenerationStatsResult =
  | {
      ok: true;
      stats: EmbeddingGenerationStats;
    }
  | {
      ok: false;
      code: "KNOWLEDGE_STATS_DATA_UNAVAILABLE";
      message: string;
    };

const EMPTY_STATS: EmbeddingGenerationStats = {
  total: 0,
  pending: 0,
  processing: 0,
  completed: 0,
  failed: 0,
};

function unavailable(): EmbeddingGenerationStatsResult {
  return {
    ok: false,
    code: "KNOWLEDGE_STATS_DATA_UNAVAILABLE",
    message: KNOWLEDGE_STATS_UNAVAILABLE_MESSAGE,
  };
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

/**
 * Embedding 分状态统计。成功且真实为 0 时 ok:true；
 * 任一关键 COUNT 失败时 ok:false，不得用全 0 伪装。
 */
export async function getEmbeddingGenerationStats(): Promise<EmbeddingGenerationStatsResult> {
  const startedAt = performance.now();

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) {
      logKnowledgeEmbeddingStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_STATS_DATA_UNAVAILABLE",
      });
      return unavailable();
    }

    if (!user) {
      logKnowledgeEmbeddingStats({
        status: "success",
        durationMs: elapsedMs(startedAt),
      });
      return { ok: true, stats: EMPTY_STATS };
    }

    const [
      totalResult,
      pendingResult,
      processingResult,
      completedResult,
      failedResult,
    ] = await Promise.all([
      executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_TOTAL_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_PENDING_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .eq("embedding_status", "pending")
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_PROCESSING_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .eq("embedding_status", "processing")
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_COMPLETED_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .eq("embedding_status", "completed")
            .retry(false)
            .abortSignal(signal),
      }),
      executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_RETRIEVAL_QUERY_NAMES.EMBEDDING_FAILED_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .eq("embedding_status", "failed")
            .retry(false)
            .abortSignal(signal),
      }),
    ]);

    if (
      totalResult.error ||
      pendingResult.error ||
      processingResult.error ||
      completedResult.error ||
      failedResult.error
    ) {
      logKnowledgeEmbeddingStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_STATS_DATA_UNAVAILABLE",
      });
      return unavailable();
    }

    const stats: EmbeddingGenerationStats = {
      total: totalResult.count ?? 0,
      pending: pendingResult.count ?? 0,
      processing: processingResult.count ?? 0,
      completed: completedResult.count ?? 0,
      failed: failedResult.count ?? 0,
    };

    logKnowledgeEmbeddingStats({
      status: "success",
      durationMs: elapsedMs(startedAt),
    });
    return { ok: true, stats };
  } catch (error: unknown) {
    if (error instanceof ReadOnlyQueryUnavailableError) {
      logKnowledgeEmbeddingStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_STATS_DATA_UNAVAILABLE",
      });
      return unavailable();
    }

    logKnowledgeEmbeddingStats({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "KNOWLEDGE_STATS_DATA_UNAVAILABLE",
    });
    return unavailable();
  }
}

export async function getEmbeddingRemainingCounts(): Promise<{
  remainingPending: number;
  remainingFailed: number;
  statsAvailable: boolean;
}> {
  const result = await getEmbeddingGenerationStats();
  if (!result.ok) {
    return {
      remainingPending: 0,
      remainingFailed: 0,
      statsAvailable: false,
    };
  }
  return {
    remainingPending: result.stats.pending,
    remainingFailed: result.stats.failed,
    statsAvailable: true,
  };
}
