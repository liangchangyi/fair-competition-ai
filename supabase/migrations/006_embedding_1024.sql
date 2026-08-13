-- 固定 document_chunks 向量维度为 1024，并创建余弦 HNSW 索引。
-- 不生成、不覆盖任何向量；已有 pending 切片保持 embedding 为 NULL。

-- 若存在非 1024 维向量，立即停止，避免破坏既有数据。
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.document_chunks
    WHERE embedding IS NOT NULL
      AND extensions.vector_dims(embedding) <> 1024
  ) THEN
    RAISE EXCEPTION
      'document_chunks 已存在非1024维向量，迁移已停止，未修改任何向量数据';
  END IF;
END;
$$;

-- 只有通过维度检查后才收紧列类型；NULL 继续允许。
ALTER TABLE public.document_chunks
  ALTER COLUMN embedding TYPE extensions.vector(1024)
  USING embedding::extensions.vector(1024);

ALTER TABLE public.document_chunks
  DROP CONSTRAINT IF EXISTS document_chunks_embedding_dimensions_check,
  DROP CONSTRAINT IF EXISTS document_chunks_completed_embedding_check,
  DROP CONSTRAINT IF EXISTS document_chunks_embedding_metadata_check;

ALTER TABLE public.document_chunks
  ADD CONSTRAINT document_chunks_embedding_dimensions_1024_check
    CHECK (embedding_dimensions IS NULL OR embedding_dimensions = 1024),
  ADD CONSTRAINT document_chunks_completed_embedding_1024_check
    CHECK (
      embedding_status <> 'completed'
      OR (
        embedding IS NOT NULL
        AND embedding_model IS NOT NULL
        AND btrim(embedding_model) <> ''
        AND embedding_dimensions = 1024
      )
    ),
  ADD CONSTRAINT document_chunks_embedding_metadata_1024_check
    CHECK (
      embedding IS NULL
      OR (
        embedding_model IS NOT NULL
        AND btrim(embedding_model) <> ''
        AND embedding_dimensions = 1024
      )
    );

-- 安全重建：删除旧未固定维度签名，再创建固定 1024 维版本。
DROP FUNCTION IF EXISTS public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid[],
  text
);

CREATE FUNCTION public.match_document_chunks(
  query_embedding extensions.vector(1024),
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

CREATE INDEX IF NOT EXISTS document_chunks_embedding_hnsw_idx
  ON public.document_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WHERE embedding IS NOT NULL
    AND embedding_status = 'completed';

-- 本 migration 不生成真实向量：
-- 既有 pending 切片继续保持 embedding = NULL、embedding_model = NULL、
-- embedding_dimensions = NULL、embedding_status = 'pending'。
