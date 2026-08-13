-- 语义检索：重建 match_document_chunks，扩展返回字段与筛选参数。
-- 可重复执行；不修改 001–007 已执行对象；不生成或修改向量。

-- 删除 006 创建的固定 1024 维版本（参数签名须与 006 一致）。
DROP FUNCTION IF EXISTS public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid[],
  text
);

CREATE FUNCTION public.match_document_chunks(
  p_query_embedding extensions.vector(1024),
  p_match_count integer DEFAULT 8,
  p_min_similarity double precision DEFAULT 0.45,
  p_document_id uuid DEFAULT NULL,
  p_document_type text DEFAULT NULL,
  p_validity_status text DEFAULT NULL,
  p_include_repealed boolean DEFAULT false
)
RETURNS TABLE (
  chunk_id uuid,
  document_id uuid,
  chunk_index integer,
  section_title text,
  section_path text,
  article_number text,
  paragraph_number text,
  content text,
  source_page_start integer,
  source_page_end integer,
  similarity double precision,
  document_title text,
  document_type text,
  issuing_authority text,
  validity_status text,
  publish_date date,
  effective_date date,
  source_url text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions, pg_temp
AS $$
  SELECT
    dc.id AS chunk_id,
    dc.document_id,
    dc.chunk_index,
    dc.section_title,
    dc.section_path,
    dc.article_number,
    dc.paragraph_number,
    dc.content,
    dc.source_page_start,
    dc.source_page_end,
    (1 - (dc.embedding <=> p_query_embedding))::double precision AS similarity,
    d.title AS document_title,
    d.document_type,
    d.issuing_authority,
    d.validity_status,
    d.publish_date,
    d.effective_date,
    d.source_url
  FROM public.document_chunks AS dc
  INNER JOIN public.documents AS d
    ON d.id = dc.document_id
  WHERE dc.embedding_status = 'completed'
    AND dc.embedding IS NOT NULL
    AND dc.embedding_dimensions = 1024
    AND extensions.vector_dims(dc.embedding) = 1024
    AND extensions.vector_dims(p_query_embedding) = 1024
    AND p_match_count BETWEEN 1 AND 20
    AND p_min_similarity >= 0
    AND p_min_similarity <= 1
    AND (
      p_include_repealed
      OR d.validity_status IS DISTINCT FROM 'repealed'
    )
    AND (
      p_document_id IS NULL
      OR dc.document_id = p_document_id
    )
    AND (
      p_document_type IS NULL
      OR btrim(p_document_type) = ''
      OR d.document_type = p_document_type
    )
    AND (
      p_validity_status IS NULL
      OR btrim(p_validity_status) = ''
      OR d.validity_status = p_validity_status
    )
    AND (1 - (dc.embedding <=> p_query_embedding)) >= p_min_similarity
  ORDER BY
    similarity DESC,
    dc.document_id ASC,
    dc.chunk_index ASC
  LIMIT LEAST(GREATEST(COALESCE(p_match_count, 8), 1), 20);
$$;

REVOKE ALL ON FUNCTION public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid,
  text,
  text,
  boolean
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid,
  text,
  text,
  boolean
) FROM anon;

GRANT EXECUTE ON FUNCTION public.match_document_chunks(
  extensions.vector,
  integer,
  double precision,
  uuid,
  text,
  text,
  boolean
) TO authenticated;

-- 本 migration 不写入向量，不修改 document_chunks 正文。
