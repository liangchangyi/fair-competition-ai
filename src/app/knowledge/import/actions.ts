"use server";

import { checkCurrentUserKnowledgeAdmin } from "@/lib/auth/roles";
import { resolveKnowledgeAdminHttpDenial } from "@/lib/auth/resolve-knowledge-admin-http";
import { sha256HexServer } from "@/lib/knowledge/content-hash-server";
import { getDocumentChunkCount } from "@/lib/knowledge/chunk-counts";
import { MissingSupabaseEnvError } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type {
  DocumentChunkMetadata,
  DocumentValidityStatus,
} from "@/types/database";
import type {
  ImportDocumentChunksErrorCode,
  ImportDocumentChunksInput,
  ImportDocumentChunksResult,
} from "@/types/document-chunk";

const MAX_CHUNKS = 500;
const MAX_CHUNK_CHARS = 10_000;
const MAX_TOTAL_BYTES = 3 * 1024 * 1024;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_VALIDITY: ReadonlySet<DocumentValidityStatus> = new Set([
  "effective",
  "pending_verification",
  "historical",
  "repealed",
]);

function logSafe(
  code: ImportDocumentChunksErrorCode,
  chunkCount?: number,
  status?: string | number,
): void {
  console.error("[importDocumentChunks]", {
    operation: "import_document_chunks",
    code,
    chunkCount: chunkCount ?? null,
    status: status ?? null,
  });
}

function fail(
  code: ImportDocumentChunksErrorCode,
  message: string,
  extras?: { duplicateChunkIndexes?: number[]; chunkCount?: number; status?: string | number },
): ImportDocumentChunksResult {
  logSafe(code, extras?.chunkCount, extras?.status);
  return {
    ok: false,
    code,
    message,
    duplicateChunkIndexes: extras?.duplicateChunkIndexes,
  };
}

function isPlainMetadata(value: unknown): value is DocumentChunkMetadata {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (typeof key !== "string") {
      return false;
    }
    if (
      entry !== undefined &&
      entry !== null &&
      typeof entry !== "string" &&
      typeof entry !== "number" &&
      typeof entry !== "boolean"
    ) {
      return false;
    }
  }
  return true;
}

export async function importDocumentChunks(
  input: ImportDocumentChunksInput,
): Promise<ImportDocumentChunksResult> {
  const chunkCount = Array.isArray(input.chunks) ? input.chunks.length : 0;

  try {
    const adminCheck = await checkCurrentUserKnowledgeAdmin();
    const denial = resolveKnowledgeAdminHttpDenial(adminCheck);
    if (denial) {
      if (denial.code === "UNAUTHENTICATED") {
        return fail("UNAUTHENTICATED", denial.message, { chunkCount });
      }
      if (denial.code === "KNOWLEDGE_ADMIN_REQUIRED") {
        return fail("KNOWLEDGE_ADMIN_REQUIRED", denial.message, { chunkCount });
      }
      if (denial.code === "AUTH_SESSION_ERROR") {
        return fail("AUTH_SESSION_ERROR", denial.message, { chunkCount });
      }
      return fail("KNOWLEDGE_ADMIN_CHECK_UNAVAILABLE", denial.message, {
        chunkCount,
      });
    }

    const supabase = await createClient();

    const documentId = String(input.documentId ?? "").trim();
    if (!UUID_RE.test(documentId)) {
      return fail("INVALID_DOCUMENT_ID", "目标文档无效", { chunkCount });
    }

    if (!Array.isArray(input.chunks) || input.chunks.length === 0) {
      return fail("NO_CHUNKS", "没有可导入的切片", { chunkCount: 0 });
    }

    if (input.chunks.length > MAX_CHUNKS) {
      return fail("TOO_MANY_CHUNKS", "切片数量过多，单次最多500个", {
        chunkCount,
      });
    }

    const { data: document, error: documentError } = await supabase
      .from("documents")
      .select("id, title, validity_status, notes")
      .eq("id", documentId)
      .maybeSingle();

    if (documentError) {
      return fail(
        "DATABASE_UNAVAILABLE",
        "暂时无法导入知识库，请稍后重试",
        { chunkCount, status: documentError.code },
      );
    }

    if (!document || !document.title?.trim()) {
      return fail("DOCUMENT_NOT_FOUND", "目标文档不存在", { chunkCount });
    }

    if (
      !ALLOWED_VALIDITY.has(document.validity_status as DocumentValidityStatus)
    ) {
      return fail("DOCUMENT_NOT_FOUND", "目标文档不存在", { chunkCount });
    }

    // 明显空占位：无标题已拦截；notes 仅为演示说明不阻止导入（测试依赖种子文档）

    let totalBytes = 0;
    const prepared: {
      document_id: string;
      chunk_index: number;
      section_title: string | null;
      section_path: string | null;
      article_number: string | null;
      paragraph_number: string | null;
      content: string;
      content_hash: string;
      source_page_start: number | null;
      source_page_end: number | null;
      token_count: number | null;
      metadata: DocumentChunkMetadata;
      embedding_status: "pending";
      embedding: null;
      embedding_model: null;
      embedding_dimensions: null;
      embedding_error: null;
    }[] = [];

    for (let i = 0; i < input.chunks.length; i += 1) {
      const chunk = input.chunks[i];
      if (!chunk) {
        return fail("INVALID_CHUNK_INDEX", "切片编号异常", { chunkCount });
      }

      const expectedIndex = i + 1;
      if (chunk.chunkIndex !== expectedIndex) {
        return fail("INVALID_CHUNK_INDEX", "切片编号异常", {
          chunkCount,
        });
      }

      const content = typeof chunk.content === "string" ? chunk.content : "";
      if (!content.trim()) {
        return fail("EMPTY_CONTENT", "切片正文不能为空", { chunkCount });
      }

      if (content.length > MAX_CHUNK_CHARS) {
        return fail("CONTENT_TOO_LONG", "单个切片正文过长", { chunkCount });
      }

      totalBytes += Buffer.byteLength(content, "utf8");
      if (totalBytes > MAX_TOTAL_BYTES) {
        return fail("TOTAL_CONTENT_TOO_LARGE", "全部切片正文总量过大", {
          chunkCount,
        });
      }

      const serverHash = sha256HexServer(content);
      const previewHash = String(chunk.previewContentHash ?? "")
        .trim()
        .toLowerCase();
      if (!previewHash || previewHash !== serverHash) {
        return fail(
          "HASH_MISMATCH",
          "切片内容在提交前发生变化，请重新解析文件",
          { chunkCount },
        );
      }

      const metadata = isPlainMetadata(chunk.metadata) ? chunk.metadata : {};

      prepared.push({
        document_id: documentId,
        chunk_index: chunk.chunkIndex,
        section_title: chunk.sectionTitle,
        section_path: chunk.sectionPath,
        article_number: chunk.articleNumber,
        paragraph_number: chunk.paragraphNumber,
        content,
        content_hash: serverHash,
        source_page_start: chunk.sourcePageStart,
        source_page_end: chunk.sourcePageEnd,
        token_count: chunk.tokenCount,
        metadata,
        embedding_status: "pending",
        embedding: null,
        embedding_model: null,
        embedding_dimensions: null,
        embedding_error: null,
      });
    }

    const { data: existing, error: existingError } = await supabase
      .from("document_chunks")
      .select("chunk_index, content_hash")
      .eq("document_id", documentId);

    if (existingError) {
      return fail(
        "DATABASE_UNAVAILABLE",
        "暂时无法导入知识库，请稍后重试",
        { chunkCount, status: existingError.code },
      );
    }

    const existingIndexes = new Set(
      (existing ?? []).map((row) => row.chunk_index),
    );
    const existingHashes = new Set(
      (existing ?? []).map((row) => row.content_hash),
    );

    const duplicateIndexes: number[] = [];
    for (const row of prepared) {
      if (
        existingIndexes.has(row.chunk_index) ||
        existingHashes.has(row.content_hash)
      ) {
        duplicateIndexes.push(row.chunk_index);
      }
    }

    if (duplicateIndexes.length > 0) {
      return fail(
        "DUPLICATE_INDEX",
        "目标文档中已存在相同序号或相同正文的切片，请先人工核对。",
        { chunkCount, duplicateChunkIndexes: duplicateIndexes },
      );
    }

    const { error: insertError } = await supabase
      .from("document_chunks")
      .insert(prepared);

    if (insertError) {
      const normalized = insertError.message.toLowerCase();
      if (
        insertError.code === "42501" ||
        normalized.includes("row-level security") ||
        normalized.includes("permission") ||
        normalized.includes("policy")
      ) {
        return fail("PERMISSION_DENIED", "当前账号无权导入知识库", {
          chunkCount,
          status: insertError.code,
        });
      }

      if (
        insertError.code === "23505" ||
        normalized.includes("duplicate") ||
        normalized.includes("unique")
      ) {
        return fail(
          "DUPLICATE_CONTENT",
          "目标文档中已存在相同序号或相同正文的切片，请先人工核对。",
          { chunkCount, status: insertError.code },
        );
      }

      return fail(
        "DATABASE_UNAVAILABLE",
        "暂时无法导入知识库，请稍后重试",
        { chunkCount, status: insertError.code },
      );
    }

    const latestCountResult = await getDocumentChunkCount(documentId);
    // 统计失败时用本次插入数量作成功反馈，不表示数据库 COUNT 结果
    const documentChunkCount = latestCountResult.ok
      ? latestCountResult.count
      : prepared.length;

    return {
      ok: true,
      documentTitle: document.title,
      insertedCount: prepared.length,
      firstChunkIndex: 1,
      lastChunkIndex: prepared.length,
      embeddingStatus: "pending",
      documentChunkCount,
    };
  } catch (error: unknown) {
    if (error instanceof MissingSupabaseEnvError) {
      return fail("DATABASE_UNAVAILABLE", "暂时无法导入知识库，请稍后重试", {
        chunkCount,
      });
    }
    return fail("UNKNOWN", "导入失败，请稍后重试", { chunkCount });
  }
}
