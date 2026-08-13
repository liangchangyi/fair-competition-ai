import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppDatabase } from "@/lib/supabase/database-types";
import type { ReviewTaskRow } from "@/types/database";
import type {
  PolicyReviewMeta,
  PolicyReviewPayload,
  PolicyReviewSource,
} from "@/types/policy-review";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePayload(value: unknown): PolicyReviewPayload | null {
  if (!isRecord(value)) return null;
  if (typeof value.summary !== "string") return null;
  if (!Array.isArray(value.riskItems)) return null;
  if (typeof value.overallRisk !== "string") return null;
  return value as unknown as PolicyReviewPayload;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function parseSource(value: unknown): PolicyReviewSource | null {
  if (!isRecord(value)) return null;
  const sourceId = asNullableString(value.sourceId);
  const documentTitle = asNullableString(value.documentTitle);
  const content = asNullableString(value.content);
  if (!sourceId || !documentTitle || !content) return null;

  return {
    sourceId,
    rank:
      typeof value.rank === "number" && Number.isFinite(value.rank)
        ? value.rank
        : 0,
    chunkId: asNullableString(value.chunkId) ?? "",
    documentId: asNullableString(value.documentId) ?? "",
    documentTitle,
    documentType: asNullableString(value.documentType),
    issuingAuthority: asNullableString(value.issuingAuthority),
    validityStatus: asNullableString(value.validityStatus),
    sectionPath: asNullableString(value.sectionPath),
    articleNumber: asNullableString(value.articleNumber),
    paragraphNumber: asNullableString(value.paragraphNumber),
    content,
    similarity:
      typeof value.similarity === "number" && Number.isFinite(value.similarity)
        ? value.similarity
        : 0,
    sourceUrl: asNullableString(value.sourceUrl),
    truncated: value.truncated === true,
  };
}

function parseSources(value: unknown): PolicyReviewSource[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseSource)
    .filter((item): item is PolicyReviewSource => item !== null)
    .sort((a, b) => a.rank - b.rank);
}

export async function loadCompletedReviewTaskResult(
  supabase: SupabaseClient<AppDatabase>,
  task: Pick<
    ReviewTaskRow,
    | "id"
    | "task_code"
    | "policy_name"
    | "issuing_authority"
    | "policy_type"
    | "overall_risk"
    | "policy_text_hash"
    | "policy_text_char_count"
    | "retrieval_count"
    | "used_source_count"
    | "risk_clause_count"
    | "citation_count"
    | "completed_at"
  >,
): Promise<{
  answer: PolicyReviewPayload;
  sources: PolicyReviewSource[];
  meta: PolicyReviewMeta;
} | null> {
  const { data: payloadRow, error } = await supabase
    .from("review_result_payloads")
    .select("result_json, citations_json, generated_at, model_name")
    .eq("task_id", task.id)
    .maybeSingle();

  if (error || !payloadRow) {
    return null;
  }

  const answer = parsePayload(payloadRow.result_json);
  if (!answer) {
    return null;
  }

  const sources = parseSources(payloadRow.citations_json);

  return {
    answer,
    sources,
    meta: {
      taskId: task.id,
      taskCode: task.task_code,
      retrievedCount: task.retrieval_count,
      usedSourceCount: task.used_source_count,
      riskItemCount: task.risk_clause_count,
      citationCount: task.citation_count,
      generationProvider: "DeepSeek",
      generationModel: payloadRow.model_name,
      policyTextHash: task.policy_text_hash ?? "",
      policyTextCharCount: task.policy_text_char_count ?? 0,
      generatedAt: payloadRow.generated_at ?? task.completed_at ?? new Date().toISOString(),
    },
  };
}
