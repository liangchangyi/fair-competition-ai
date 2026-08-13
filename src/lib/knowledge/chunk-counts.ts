import "server-only";

import { getRequestAuth } from "@/lib/auth/request-auth";
import {
  KNOWLEDGE_CHUNK_STATS_UNAVAILABLE_MESSAGE,
  KNOWLEDGE_MANAGEMENT_QUERY_NAMES,
} from "@/lib/knowledge/knowledge-management-query-names";
import { logKnowledgeChunkStats } from "@/lib/knowledge/knowledge-management-log";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";

export type ChunkCountsResult =
  | {
      ok: true;
      countsByDocumentId: Record<string, number>;
    }
  | {
      ok: false;
      code: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE";
      message: string;
    };

export type DocumentChunkCountResult =
  | {
      ok: true;
      count: number;
    }
  | {
      ok: false;
      code: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE";
      message: string;
    };

function unavailable(): ChunkCountsResult {
  return {
    ok: false,
    code: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
    message: KNOWLEDGE_CHUNK_STATS_UNAVAILABLE_MESSAGE,
  };
}

function countUnavailable(): DocumentChunkCountResult {
  return {
    ok: false,
    code: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
    message: KNOWLEDGE_CHUNK_STATS_UNAVAILABLE_MESSAGE,
  };
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

/**
 * 统计各文档当前切片数量（仅登录用户可读，受 RLS 约束）。
 * 成功且无 chunk → ok:true 空对象；数据库失败 → ok:false。
 */
export async function getDocumentChunkCounts(): Promise<ChunkCountsResult> {
  const startedAt = performance.now();

  try {
    const auth = await getRequestAuth();
    if (auth.authSessionUnavailable) {
      logKnowledgeChunkStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
      });
      return unavailable();
    }

    if (!auth.user) {
      logKnowledgeChunkStats({
        status: "success",
        durationMs: elapsedMs(startedAt),
      });
      return { ok: true, countsByDocumentId: {} };
    }

    const { supabase } = auth;
    let result;
    try {
      result = await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.CHUNK_DOCUMENT_IDS,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("document_id")
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logKnowledgeChunkStats({
          status: "data-unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
        });
        return unavailable();
      }
      throw error;
    }

    if (result.error) {
      logKnowledgeChunkStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
      });
      return unavailable();
    }

    const counts: Record<string, number> = {};
    for (const row of (result.data ?? []) as Array<{ document_id: string }>) {
      counts[row.document_id] = (counts[row.document_id] ?? 0) + 1;
    }

    logKnowledgeChunkStats({
      status: "success",
      durationMs: elapsedMs(startedAt),
    });
    return { ok: true, countsByDocumentId: counts };
  } catch {
    logKnowledgeChunkStats({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
    });
    return unavailable();
  }
}

export async function getDocumentChunkCount(
  documentId: string,
): Promise<DocumentChunkCountResult> {
  const startedAt = performance.now();

  try {
    const auth = await getRequestAuth();
    if (auth.authSessionUnavailable || !auth.user) {
      logKnowledgeChunkStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
      });
      return countUnavailable();
    }

    const { supabase } = auth;
    let result;
    try {
      result = await executeReadOnlySupabaseQuery({
        queryName: KNOWLEDGE_MANAGEMENT_QUERY_NAMES.DOCUMENT_CHUNK_COUNT,
        query: (signal) =>
          supabase
            .from("document_chunks")
            .select("id", { count: "exact", head: true })
            .eq("document_id", documentId)
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logKnowledgeChunkStats({
          status: "data-unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
        });
        return countUnavailable();
      }
      throw error;
    }

    if (result.error) {
      logKnowledgeChunkStats({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
      });
      return countUnavailable();
    }

    logKnowledgeChunkStats({
      status: "success",
      durationMs: elapsedMs(startedAt),
    });
    return { ok: true, count: result.count ?? 0 };
  } catch {
    logKnowledgeChunkStats({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "KNOWLEDGE_CHUNK_STATS_UNAVAILABLE",
    });
    return countUnavailable();
  }
}
