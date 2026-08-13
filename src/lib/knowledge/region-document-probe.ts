import "server-only";

import { logRegionDocumentProbe } from "@/lib/knowledge/region-document-probe-log";
import {
  REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE,
  REGION_RETRIEVAL_QUERY_NAMES,
} from "@/lib/knowledge/region-retrieval-query-names";
import {
  executeReadOnlySupabaseQuery,
  ReadOnlyQueryUnavailableError,
} from "@/lib/supabase/execute-read-only-query";
import { createClient } from "@/lib/supabase/server";

export type RegionDocumentProbeResult =
  | {
      ok: true;
      hasDocuments: boolean;
    }
  | {
      ok: false;
      code: "REGION_DOCUMENT_PROBE_UNAVAILABLE";
      message: string;
    };

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

function unavailableResult(): Extract<
  RegionDocumentProbeResult,
  { ok: false }
> {
  return {
    ok: false,
    code: "REGION_DOCUMENT_PROBE_UNAVAILABLE",
    message: REGION_DOCUMENT_PROBE_UNAVAILABLE_MESSAGE,
  };
}

/**
 * 探测知识库是否存在匹配地区关键词的规范文档。
 * 查询失败不得伪装成“无地区文档”。
 */
export async function probeKnowledgeBaseRegionDocuments(
  region: string,
): Promise<RegionDocumentProbeResult> {
  const startedAt = performance.now();
  const sanitized = region.replace(/[%_,]/g, "").trim();

  if (!sanitized) {
    logRegionDocumentProbe({
      status: "no-documents",
      durationMs: elapsedMs(startedAt),
    });
    return { ok: true, hasDocuments: false };
  }

  try {
    const supabase = await createClient();

    let result;
    try {
      result = await executeReadOnlySupabaseQuery({
        queryName: REGION_RETRIEVAL_QUERY_NAMES.DOCUMENT_PROBE,
        query: (signal) =>
          supabase
            .from("documents")
            .select("id", { count: "exact", head: true })
            .or(
              `title.ilike.%${sanitized}%,issuing_authority.ilike.%${sanitized}%`,
            )
            .retry(false)
            .abortSignal(signal),
      });
    } catch (error: unknown) {
      if (error instanceof ReadOnlyQueryUnavailableError) {
        logRegionDocumentProbe({
          status: "data-unavailable",
          durationMs: elapsedMs(startedAt),
          errorCode: "REGION_DOCUMENT_PROBE_UNAVAILABLE",
        });
        return unavailableResult();
      }
      throw error;
    }

    if (result.error) {
      logRegionDocumentProbe({
        status: "data-unavailable",
        durationMs: elapsedMs(startedAt),
        errorCode: result.error.code ?? "REGION_DOCUMENT_PROBE_UNAVAILABLE",
      });
      return unavailableResult();
    }

    const hasDocuments = (result.count ?? 0) > 0;
    logRegionDocumentProbe({
      status: hasDocuments ? "has-documents" : "no-documents",
      durationMs: elapsedMs(startedAt),
    });
    return { ok: true, hasDocuments };
  } catch {
    logRegionDocumentProbe({
      status: "data-unavailable",
      durationMs: elapsedMs(startedAt),
      errorCode: "REGION_DOCUMENT_PROBE_UNAVAILABLE",
    });
    return unavailableResult();
  }
}
