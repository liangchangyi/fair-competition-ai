-- 同一用户最多一条活动审查任务（draft/processing）。
-- 创建索引前将重复活动任务中较旧者标记为 REVIEW_TASK_SUPERSEDED，不删除记录。
-- 扩展 create_review_task_idempotent 以处理并发限制与唯一索引竞态。

-- ---------------------------------------------------------------------------
-- 兼容已有重复活动任务：保留最新一条，其余标记 failed
-- ---------------------------------------------------------------------------
WITH ranked_active AS (
  SELECT
    t.id,
    ROW_NUMBER() OVER (
      PARTITION BY t.user_id
      ORDER BY
        COALESCE(t.updated_at, t.started_at, t.created_at) DESC,
        t.id DESC
    ) AS row_num
  FROM public.review_tasks t
  WHERE t.status IN ('draft', 'processing')
)
UPDATE public.review_tasks rt
SET
  status = 'failed',
  error_message = 'REVIEW_TASK_SUPERSEDED',
  failed_at = now(),
  completed_at = NULL
FROM ranked_active ra
WHERE rt.id = ra.id
  AND ra.row_num > 1;

-- ---------------------------------------------------------------------------
-- 部分唯一索引：每用户最多一条 draft/processing 任务
-- draft 在应用层映射为 pending
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS review_tasks_user_id_one_active_task_idx
  ON public.review_tasks (user_id)
  WHERE status IN ('draft', 'processing');

-- ---------------------------------------------------------------------------
-- create_review_task_idempotent：幂等 + 单活动任务限制
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_review_task_idempotent(
  p_request_key uuid,
  p_policy_name text,
  p_issuing_authority text,
  p_policy_type text,
  p_policy_text_hash text,
  p_policy_text_char_count integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_task_id uuid;
  v_task_code text;
  v_status text;
  v_created boolean := false;
  v_blocked_by_active boolean := false;
  v_concurrency_guard text := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_request_key IS NULL THEN
    RAISE EXCEPTION 'request_key required' USING ERRCODE = 'P0001';
  END IF;

  SELECT id, task_code, status
  INTO v_task_id, v_task_code, v_status
  FROM public.review_tasks
  WHERE user_id = v_uid
    AND request_key = p_request_key;

  IF v_task_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'task_id', v_task_id,
      'task_code', v_task_code,
      'status', v_status,
      'created', false,
      'blocked_by_active_task', false
    );
  END IF;

  SELECT id, task_code, status
  INTO v_task_id, v_task_code, v_status
  FROM public.review_tasks
  WHERE user_id = v_uid
    AND status IN ('draft', 'processing')
  ORDER BY COALESCE(updated_at, started_at, created_at) DESC, id DESC
  LIMIT 1;

  IF v_task_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'task_id', v_task_id,
      'task_code', v_task_code,
      'status', v_status,
      'created', false,
      'blocked_by_active_task', true,
      'concurrency_guard', 'existing-active'
    );
  END IF;

  BEGIN
    INSERT INTO public.review_tasks (
      user_id,
      request_key,
      policy_name,
      issuing_authority,
      policy_type,
      status,
      overall_risk,
      started_at,
      policy_text_hash,
      policy_text_char_count,
      risk_clause_count,
      missing_fact_count,
      citation_count,
      retrieval_count,
      used_source_count
    )
    VALUES (
      v_uid,
      p_request_key,
      p_policy_name,
      p_issuing_authority,
      p_policy_type,
      'processing',
      'analyzing',
      now(),
      p_policy_text_hash,
      p_policy_text_char_count,
      0,
      0,
      0,
      0,
      0
    )
    RETURNING id, task_code, status
    INTO v_task_id, v_task_code, v_status;

    v_created := true;
  EXCEPTION
    WHEN unique_violation THEN
      SELECT id, task_code, status
      INTO v_task_id, v_task_code, v_status
      FROM public.review_tasks
      WHERE user_id = v_uid
        AND request_key = p_request_key;

      IF v_task_id IS NOT NULL THEN
        v_created := false;
        v_blocked_by_active := false;
      ELSE
        SELECT id, task_code, status
        INTO v_task_id, v_task_code, v_status
        FROM public.review_tasks
        WHERE user_id = v_uid
          AND status IN ('draft', 'processing')
        ORDER BY COALESCE(updated_at, started_at, created_at) DESC, id DESC
        LIMIT 1;

        IF v_task_id IS NULL THEN
          RAISE;
        END IF;

        v_created := false;
        v_blocked_by_active := true;
        v_concurrency_guard := 'unique-conflict';
      END IF;
  END;

  IF v_task_id IS NULL THEN
    RAISE EXCEPTION 'task not found after idempotent create' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'task_id', v_task_id,
    'task_code', v_task_code,
    'status', v_status,
    'created', v_created,
    'blocked_by_active_task', v_blocked_by_active,
    'concurrency_guard', v_concurrency_guard
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_review_task_idempotent(
  uuid, text, text, text, text, integer
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_review_task_idempotent(
  uuid, text, text, text, text, integer
) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_review_task_idempotent(
  uuid, text, text, text, text, integer
) TO authenticated;
