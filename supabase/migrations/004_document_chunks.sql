-- 文档正文切片与向量检索基础。
-- 可重复执行；不修改 001/002/003 已执行对象；不插入演示切片。
-- 复用已有 public.set_updated_at()。
-- embedding 暂不固定维度，也不创建 HNSW/IVFFlat 索引（待选定 Embedding 模型后再单独 migration）。

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- document_chunks：法律规范正文切片（本阶段无向量数据）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents (id) ON DELETE CASCADE,
  chunk_index integer NOT NULL,
  section_title text,
  section_path text,
  article_number text,
  paragraph_number text,
  content text NOT NULL,
  content_hash text NOT NULL,
  source_page_start integer,
  source_page_end integer,
  token_count integer,
  embedding extensions.vector,
  embedding_model text,
  embedding_dimensions integer,
  embedding_status text NOT NULL DEFAULT 'pending',
  embedding_error text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_chunks_document_chunk_index_unique
    UNIQUE (document_id, chunk_index),
  CONSTRAINT document_chunks_document_content_hash_unique
    UNIQUE (document_id, content_hash),
  CONSTRAINT document_chunks_chunk_index_check
    CHECK (chunk_index > 0),
  CONSTRAINT document_chunks_content_not_blank_check
    CHECK (length(btrim(content)) > 0),
  CONSTRAINT document_chunks_token_count_check
    CHECK (token_count IS NULL OR token_count >= 0),
  CONSTRAINT document_chunks_embedding_dimensions_check
    CHECK (embedding_dimensions IS NULL OR embedding_dimensions > 0),
  CONSTRAINT document_chunks_source_page_start_check
    CHECK (source_page_start IS NULL OR source_page_start >= 1),
  CONSTRAINT document_chunks_source_page_end_check
    CHECK (source_page_end IS NULL OR source_page_end >= 1),
  CONSTRAINT document_chunks_source_page_range_check
    CHECK (
      source_page_start IS NULL
      OR source_page_end IS NULL
      OR source_page_end >= source_page_start
    ),
  CONSTRAINT document_chunks_embedding_status_check
    CHECK (
      embedding_status IN (
        'pending',
        'processing',
        'completed',
        'failed',
        'not_required'
      )
    ),
  CONSTRAINT document_chunks_completed_embedding_check
    CHECK (
      embedding_status <> 'completed'
      OR (
        embedding IS NOT NULL
        AND embedding_model IS NOT NULL
        AND btrim(embedding_model) <> ''
        AND embedding_dimensions IS NOT NULL
      )
    ),
  CONSTRAINT document_chunks_embedding_metadata_check
    CHECK (
      embedding IS NULL
      OR (
        embedding_model IS NOT NULL
        AND btrim(embedding_model) <> ''
        AND embedding_dimensions IS NOT NULL
      )
    )
);

CREATE INDEX IF NOT EXISTS document_chunks_document_id_idx
  ON public.document_chunks (document_id);

CREATE INDEX IF NOT EXISTS document_chunks_document_id_chunk_index_idx
  ON public.document_chunks (document_id, chunk_index);

CREATE INDEX IF NOT EXISTS document_chunks_article_number_idx
  ON public.document_chunks (article_number);

CREATE INDEX IF NOT EXISTS document_chunks_embedding_status_idx
  ON public.document_chunks (embedding_status);

CREATE INDEX IF NOT EXISTS document_chunks_created_at_idx
  ON public.document_chunks (created_at);

DROP TRIGGER IF EXISTS document_chunks_set_updated_at ON public.document_chunks;
CREATE TRIGGER document_chunks_set_updated_at
  BEFORE UPDATE ON public.document_chunks
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "document_chunks_select_authenticated"
  ON public.document_chunks;
CREATE POLICY "document_chunks_select_authenticated"
  ON public.document_chunks
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.document_chunks FROM PUBLIC;
GRANT SELECT ON TABLE public.document_chunks TO authenticated;

-- ---------------------------------------------------------------------------
-- match_document_chunks：余弦相似度检索（SECURITY INVOKER，受 RLS 约束）
-- 查询参数与列均使用未固定维度的 extensions.vector，避免绑定具体 Embedding 模型。
-- 当前无向量数据时返回空结果属正常。
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.match_document_chunks(
  query_embedding extensions.vector,
  match_count integer DEFAULT 10,
  min_similarity double precision DEFAULT 0.50,
  filter_document_ids uuid[] DEFAULT NULL,
  filter_embedding_model text DEFAULT NULL
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  document_title text,
  document_type text,
  validity_status text,
  section_title text,
  section_path text,
  article_number text,
  paragraph_number text,
  content text,
  source_page_start integer,
  source_page_end integer,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions, pg_temp
AS $$
  SELECT
    dc.id AS chunk_id,
    dc.document_id,
    d.title AS document_title,
    d.document_type,
    d.validity_status,
    dc.section_title,
    dc.section_path,
    dc.article_number,
    dc.paragraph_number,
    dc.content,
    dc.source_page_start,
    dc.source_page_end,
    (1 - (dc.embedding <=> query_embedding))::double precision AS similarity
  FROM public.document_chunks AS dc
  INNER JOIN public.documents AS d
    ON d.id = dc.document_id
  WHERE dc.embedding IS NOT NULL
    AND dc.embedding_status = 'completed'
    AND d.validity_status IS DISTINCT FROM 'repealed'
    AND (
      filter_document_ids IS NULL
      OR dc.document_id = ANY (filter_document_ids)
    )
    AND (
      filter_embedding_model IS NULL
      OR dc.embedding_model = filter_embedding_model
    )
    AND (1 - (dc.embedding <=> query_embedding)) >= min_similarity
  ORDER BY dc.embedding <=> query_embedding ASC
  LIMIT LEAST(GREATEST(COALESCE(match_count, 10), 1), 50);
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid[],
  text
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid[],
  text
) TO authenticated;

-- 本 migration 不插入任何 document_chunks 演示行。
-- 初始记录数为 0 属正常：正文尚未导入，也未选定 Embedding 模型或生成向量。
-- 不要在 SQL Editor 中手工填写伪造法律正文或随机向量。
