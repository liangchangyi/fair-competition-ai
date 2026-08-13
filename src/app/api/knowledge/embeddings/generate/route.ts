import { NextResponse } from "next/server";
import { checkCurrentUserKnowledgeAdmin } from "@/lib/auth/roles";
import { resolveKnowledgeAdminHttpDenial } from "@/lib/auth/resolve-knowledge-admin-http";
import { embedTexts } from "@/lib/embedding/embed-texts";
import {
  EmbeddingServiceError,
  toEmbeddingServiceError,
} from "@/lib/embedding/errors";
import { toPgVectorLiteral } from "@/lib/embedding/vector-literal";
import {
  getEmbeddingGenerationStats,
  getEmbeddingRemainingCounts,
} from "@/lib/knowledge/embedding-stats";
import { createClient } from "@/lib/supabase/server";
import type {
  ClaimedDocumentChunk,
  EmbeddingCompletePayloadItem,
  EmbeddingGenerationApiResponse,
} from "@/types/embedding-generation";
import type { EmbeddingErrorCode } from "@/types/embedding";

const BATCH_LIMIT = 10;
const MAX_CONTENT_LENGTH = 8000;

type GenerateRequestBody = {
  retryFailed?: boolean;
};

function isSafeErrorCode(code: string): code is EmbeddingErrorCode {
  return /^[A-Z0-9_]+$/.test(code) && code.length <= 100;
}

function logBatchResult(input: {
  claimed: number;
  completed: number;
  failed: number;
  code: string;
}): void {
  console.error(
    `operation=embedding-batch claimed=${input.claimed} completed=${input.completed} failed=${input.failed} code=${input.code}`,
  );
}

async function failClaimedChunks(
  chunkIds: string[],
  errorCode: EmbeddingErrorCode | "EMBEDDING_TEXT_INVALID",
): Promise<number> {
  if (chunkIds.length === 0) {
    return 0;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fail_document_chunk_embeddings", {
    p_chunk_ids: chunkIds,
    p_error_code: errorCode,
  });

  if (error) {
    throw new EmbeddingServiceError({
      code: "EMBEDDING_PROVIDER_ERROR",
      message: "数据库更新失败，向量写入已中止",
      status: 502,
    });
  }

  return typeof data === "number" ? data : 0;
}

function validateClaimedContent(
  chunks: ClaimedDocumentChunk[],
): EmbeddingErrorCode | "EMBEDDING_TEXT_INVALID" | null {
  for (const chunk of chunks) {
    const text = chunk.content.trim();
    if (!text) {
      return "EMBEDDING_TEXT_INVALID";
    }
    if (text.length > MAX_CONTENT_LENGTH) {
      return "EMBEDDING_TEXT_TOO_LONG";
    }
  }
  return null;
}

function buildEmptySuccess(
  remaining: { remainingPending: number; remainingFailed: number },
): EmbeddingGenerationApiResponse {
  return {
    ok: true,
    claimedCount: 0,
    completedCount: 0,
    failedCount: 0,
    remainingPending: remaining.remainingPending,
    remainingFailed: remaining.remainingFailed,
    model: "text-embedding-v4",
    dimensions: 1024,
  };
}

export async function POST(
  request: Request,
): Promise<NextResponse<EmbeddingGenerationApiResponse>> {
  let claimedCount = 0;
  let completedCount = 0;
  let failedCount = 0;
  let claimedChunkIds: string[] = [];

  try {
    const adminCheck = await checkCurrentUserKnowledgeAdmin();
    const denial = resolveKnowledgeAdminHttpDenial(adminCheck);
    if (denial) {
      const remaining = await getEmbeddingRemainingCounts();
      return NextResponse.json(
        {
          ok: false,
          code: denial.code,
          message: denial.message,
          claimedCount: 0,
          failedCount: 0,
          remainingPending: remaining.remainingPending,
          remainingFailed: remaining.remainingFailed,
        },
        { status: denial.status },
      );
    }

    const supabase = await createClient();

    let body: GenerateRequestBody = {};
    try {
      body = (await request.json()) as GenerateRequestBody;
    } catch {
      body = {};
    }

    const retryFailed = body.retryFailed === true;

    const { data: claimedRows, error: claimError } = await supabase.rpc(
      "claim_document_chunks_for_embedding",
      {
        p_limit: BATCH_LIMIT,
        p_retry_failed: retryFailed,
      },
    );

    if (claimError) {
      throw new EmbeddingServiceError({
        code: "EMBEDDING_PROVIDER_ERROR",
        message: "领取待处理切片失败",
        status: 502,
      });
    }

    const claimedChunks = (claimedRows ?? []) as ClaimedDocumentChunk[];
    claimedCount = claimedChunks.length;
    claimedChunkIds = claimedChunks.map((chunk) => chunk.id);

    const remaining = await getEmbeddingRemainingCounts();

    if (claimedCount === 0) {
      logBatchResult({
        claimed: 0,
        completed: 0,
        failed: 0,
        code: "OK",
      });
      return NextResponse.json(buildEmptySuccess(remaining), { status: 200 });
    }

    const contentError = validateClaimedContent(claimedChunks);
    if (contentError) {
      failedCount = await failClaimedChunks(claimedChunkIds, contentError);
      const afterFail = await getEmbeddingRemainingCounts();
      logBatchResult({
        claimed: claimedCount,
        completed: 0,
        failed: failedCount,
        code: contentError,
      });
      return NextResponse.json(
        {
          ok: false,
          code: contentError,
          message:
            contentError === "EMBEDDING_TEXT_TOO_LONG"
              ? "切片正文超过8000字符，无法生成向量"
              : "切片正文为空或格式无效，无法生成向量",
          claimedCount,
          failedCount,
          remainingPending: afterFail.remainingPending,
          remainingFailed: afterFail.remainingFailed,
        },
        { status: 400 },
      );
    }

    const texts = claimedChunks.map((chunk) => chunk.content.trim());

    let batchResult;
    try {
      batchResult = await embedTexts({
        texts,
        purpose: "document",
      });
    } catch (error: unknown) {
      const safeError = toEmbeddingServiceError(error);
      const errorCode = isSafeErrorCode(safeError.code)
        ? safeError.code
        : "EMBEDDING_UNKNOWN_ERROR";
      failedCount = await failClaimedChunks(claimedChunkIds, errorCode);
      const afterFail = await getEmbeddingRemainingCounts();
      logBatchResult({
        claimed: claimedCount,
        completed: 0,
        failed: failedCount,
        code: errorCode,
      });
      return NextResponse.json(
        {
          ok: false,
          code: errorCode,
          message: safeError.message,
          claimedCount,
          failedCount,
          remainingPending: afterFail.remainingPending,
          remainingFailed: afterFail.remainingFailed,
        },
        { status: safeError.status },
      );
    }

    const completePayload: EmbeddingCompletePayloadItem[] = claimedChunks.map(
      (chunk, index) => ({
        id: chunk.id,
        embedding: toPgVectorLiteral(batchResult.embeddings[index]),
        model: "text-embedding-v4",
        dimensions: 1024,
      }),
    );

    const { data: completedRows, error: completeError } = await supabase.rpc(
      "complete_document_chunk_embeddings",
      {
        p_results: completePayload,
      },
    );

    if (completeError || typeof completedRows !== "number") {
      const failResult = await failClaimedChunks(
        claimedChunkIds,
        "EMBEDDING_PROVIDER_ERROR",
      );
      failedCount = failResult;
      const afterFail = await getEmbeddingRemainingCounts();
      logBatchResult({
        claimed: claimedCount,
        completed: 0,
        failed: failedCount,
        code: "EMBEDDING_PROVIDER_ERROR",
      });
      return NextResponse.json(
        {
          ok: false,
          code: "EMBEDDING_PROVIDER_ERROR",
          message: "数据库写入失败，本批向量未保存",
          claimedCount,
          failedCount,
          remainingPending: afterFail.remainingPending,
          remainingFailed: afterFail.remainingFailed,
        },
        { status: 502 },
      );
    }

    completedCount = completedRows;
    failedCount = Math.max(claimedCount - completedCount, 0);
    const afterComplete = await getEmbeddingGenerationStats();
    const remainingPending = afterComplete.ok
      ? afterComplete.stats.pending
      : 0;
    const remainingFailed = afterComplete.ok
      ? afterComplete.stats.failed
      : 0;

    logBatchResult({
      claimed: claimedCount,
      completed: completedCount,
      failed: failedCount,
      code: "OK",
    });

    return NextResponse.json(
      {
        ok: true,
        claimedCount,
        completedCount,
        failedCount,
        remainingPending,
        remainingFailed,
        model: "text-embedding-v4",
        dimensions: 1024,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    const safeError = toEmbeddingServiceError(error);
    const errorCode = isSafeErrorCode(safeError.code)
      ? safeError.code
      : "EMBEDDING_UNKNOWN_ERROR";

    if (claimedChunkIds.length > 0) {
      try {
        failedCount = await failClaimedChunks(claimedChunkIds, errorCode);
      } catch {
        failedCount = claimedCount;
      }
    }

    const remaining = await getEmbeddingRemainingCounts();
    logBatchResult({
      claimed: claimedCount,
      completed: completedCount,
      failed: failedCount,
      code: errorCode,
    });

    return NextResponse.json(
      {
        ok: false,
        code: errorCode,
        message: safeError.message,
        claimedCount,
        failedCount,
        remainingPending: remaining.remainingPending,
        remainingFailed: remaining.remainingFailed,
      },
      { status: safeError.status },
    );
  }
}
