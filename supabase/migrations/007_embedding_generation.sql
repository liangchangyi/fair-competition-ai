-- 文档切片向量批量生成：状态字段、领取/完成/失败 RPC。
-- 可重复执行；不修改 001–006 已执行对象；不生成任何向量。
-- 不创建第二个 HNSW 索引。

-- ---------------------------------------------------------------------------
-- 新增处理状态字段
-- ---------------------------------------------------------------------------
ALTER TABLE public.document_chunks
  ADD COLUMN IF NOT EXISTS embedding_attempt_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS embedding_last_attempt_at timestamptz;

ALTER TABLE public.document_chunks
  DROP CONSTRAINT IF EXISTS document_chunks_embedding_attempt_count_check;

ALTER TABLE public.document_chunks
  ADD CONSTRAINT document_chunks_embedding_attempt_count_check
    CHECK (embedding_attempt_count >= 0);

CREATE INDEX IF NOT EXISTS document_chunks_embedding_last_attempt_at_idx
  ON public.document_chunks (embedding_last_attempt_at);

-- embedding_status 索引已在 004 创建：document_chunks_embedding_status_idx

-- ---------------------------------------------------------------------------
-- claim_document_chunks_for_embedding：管理员领取待处理切片（最多10条）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_document_chunks_for_embedding(
  p_limit integer DEFAULT 10,
  p_retry_failed boolean DEFAULT false
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  chunk_index integer,
  content text,
  embedding_attempt_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_limit integer;
BEGIN
  IF NOT public.is_knowledge_admin() THEN
    RAISE EXCEPTION 'knowledge_admin_required'
      USING ERRCODE = '42501';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 10), 1), 10);

  RETURN QUERY
  WITH candidates AS (
    SELECT dc.id
    FROM public.document_chunks AS dc
    WHERE (
      dc.embedding_status = 'pending'
      OR (
        p_retry_failed
        AND dc.embedding_status = 'failed'
        AND dc.embedding_attempt_count < 3
      )
      OR (
        dc.embedding_status = 'processing'
        AND dc.embedding_last_attempt_at IS NOT NULL
        AND dc.embedding_last_attempt_at < (now() - interval '15 minutes')
      )
    )
    ORDER BY dc.document_id ASC, dc.chunk_index ASC
    LIMIT v_limit
    FOR UPDATE OF dc SKIP LOCKED
  ),
  updated AS (
    UPDATE public.document_chunks AS dc
    SET
      embedding_status = 'processing',
      embedding_error = NULL,
      embedding_attempt_count = dc.embedding_attempt_count + 1,
      embedding_last_attempt_at = now(),
      updated_at = now()
    FROM candidates AS c
    WHERE dc.id = c.id
    RETURNING
      dc.id,
      dc.document_id,
      dc.chunk_index,
      dc.content,
      dc.embedding_attempt_count
  )
  SELECT
    u.id,
    u.document_id,
    u.chunk_index,
    u.content,
    u.embedding_attempt_count
  FROM updated AS u
  ORDER BY u.document_id ASC, u.chunk_index ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_document_chunks_for_embedding(integer, boolean)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_document_chunks_for_embedding(integer, boolean)
  FROM anon;
GRANT EXECUTE ON FUNCTION public.claim_document_chunks_for_embedding(integer, boolean)
  TO authenticated;

-- ---------------------------------------------------------------------------
-- complete_document_chunk_embeddings：原子写入一批向量（最多10条）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_document_chunk_embeddings(
  p_results jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_item jsonb;
  v_id uuid;
  v_embedding_text text;
  v_model text;
  v_dimensions integer;
  v_embedding extensions.vector(1024);
  v_updated integer := 0;
  v_batch_size integer;
BEGIN
  IF NOT public.is_knowledge_admin() THEN
    RAISE EXCEPTION 'knowledge_admin_required'
      USING ERRCODE = '42501';
  END IF;

  IF p_results IS NULL OR jsonb_typeof(p_results) <> 'array' THEN
    RAISE EXCEPTION 'invalid_results_format'
      USING ERRCODE = '22023';
  END IF;

  v_batch_size := jsonb_array_length(p_results);
  IF v_batch_size < 1 OR v_batch_size > 10 THEN
    RAISE EXCEPTION 'invalid_batch_size'
      USING ERRCODE = '22023';
  END IF;

  FOR v_item IN
    SELECT value
    FROM jsonb_array_elements(p_results)
  LOOP
    IF NOT (v_item ? 'id' AND v_item ? 'embedding' AND v_item ? 'model' AND v_item ? 'dimensions') THEN
      RAISE EXCEPTION 'invalid_result_item'
        USING ERRCODE = '22023';
    END IF;

    BEGIN
      v_id := (v_item ->> 'id')::uuid;
    EXCEPTION
      WHEN invalid_text_representation THEN
        RAISE EXCEPTION 'invalid_chunk_id'
          USING ERRCODE = '22023';
    END;

    v_embedding_text := v_item ->> 'embedding';
    v_model := v_item ->> 'model';
    v_dimensions := (v_item ->> 'dimensions')::integer;

    IF v_model IS DISTINCT FROM 'text-embedding-v4' THEN
      RAISE EXCEPTION 'invalid_model'
        USING ERRCODE = '22023';
    END IF;

    IF v_dimensions IS DISTINCT FROM 1024 THEN
      RAISE EXCEPTION 'invalid_dimensions'
        USING ERRCODE = '22023';
    END IF;

    BEGIN
      v_embedding := v_embedding_text::extensions.vector(1024);
    EXCEPTION
      WHEN OTHERS THEN
        RAISE EXCEPTION 'invalid_embedding_vector'
          USING ERRCODE = '22023';
    END;

    UPDATE public.document_chunks AS dc
    SET
      embedding = v_embedding,
      embedding_model = 'text-embedding-v4',
      embedding_dimensions = 1024,
      embedding_status = 'completed',
      embedding_error = NULL,
      updated_at = now()
    WHERE dc.id = v_id
      AND dc.embedding_status = 'processing';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'chunk_not_processing'
        USING ERRCODE = '22023';
    END IF;

    v_updated := v_updated + 1;
  END LOOP;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_document_chunk_embeddings(jsonb)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_document_chunk_embeddings(jsonb)
  FROM anon;
GRANT EXECUTE ON FUNCTION public.complete_document_chunk_embeddings(jsonb)
  TO authenticated;

-- ---------------------------------------------------------------------------
-- fail_document_chunk_embeddings：原子标记一批失败（最多10条）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fail_document_chunk_embeddings(
  p_chunk_ids uuid[],
  p_error_code text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.is_knowledge_admin() THEN
    RAISE EXCEPTION 'knowledge_admin_required'
      USING ERRCODE = '42501';
  END IF;

  IF p_chunk_ids IS NULL OR array_length(p_chunk_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'empty_chunk_ids'
      USING ERRCODE = '22023';
  END IF;

  IF array_length(p_chunk_ids, 1) < 1 OR array_length(p_chunk_ids, 1) > 10 THEN
    RAISE EXCEPTION 'invalid_batch_size'
      USING ERRCODE = '22023';
  END IF;

  IF p_error_code IS NULL
    OR length(p_error_code) < 1
    OR length(p_error_code) > 100
    OR p_error_code !~ '^[A-Z0-9_]+$'
  THEN
    RAISE EXCEPTION 'invalid_error_code'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.document_chunks AS dc
  SET
    embedding_status = 'failed',
    embedding_error = p_error_code,
    embedding = NULL,
    embedding_model = NULL,
    embedding_dimensions = NULL,
    updated_at = now()
  WHERE dc.id = ANY (p_chunk_ids)
    AND dc.embedding_status = 'processing';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.fail_document_chunk_embeddings(uuid[], text)
  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fail_document_chunk_embeddings(uuid[], text)
  FROM anon;
GRANT EXECUTE ON FUNCTION public.fail_document_chunk_embeddings(uuid[], text)
  TO authenticated;

-- 本 migration 不生成真实向量；现有 pending 切片保持 pending。
