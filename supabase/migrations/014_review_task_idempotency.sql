-- 审查任务幂等键：同一用户相同 request_key 只能创建一条任务。
-- 可重复执行；不修改旧记录；历史任务 request_key 可为 NULL。

ALTER TABLE public.review_tasks
  ADD COLUMN IF NOT EXISTS request_key uuid;

CREATE UNIQUE INDEX IF NOT EXISTS review_tasks_user_id_request_key_unique
  ON public.review_tasks (user_id, request_key);

-- ---------------------------------------------------------------------------
-- create_review_task_idempotent：依赖 (user_id, request_key) 唯一约束处理并发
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_request_key IS NULL THEN
    RAISE EXCEPTION 'request_key required' USING ERRCODE = 'P0001';
  END IF;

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
  ON CONFLICT (user_id, request_key) DO NOTHING
  RETURNING id, task_code, status INTO v_task_id, v_task_code, v_status;

  IF v_task_id IS NOT NULL THEN
    v_created := true;
  ELSE
    SELECT id, task_code, status
    INTO v_task_id, v_task_code, v_status
    FROM public.review_tasks
    WHERE user_id = v_uid
      AND request_key = p_request_key;
  END IF;

  IF v_task_id IS NULL THEN
    RAISE EXCEPTION 'task not found after idempotent create' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'task_id', v_task_id,
    'task_code', v_task_code,
    'status', v_status,
    'created', v_created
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
