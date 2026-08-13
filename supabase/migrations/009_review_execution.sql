-- 政策审查执行扩展：任务哈希/检索元数据 + 单任务结构化结果表 + 完成/失败 RPC。
-- 可重复执行；不修改 003 已执行内容；不插入演示数据。
-- 不保存完整政策原文。

-- ---------------------------------------------------------------------------
-- review_tasks：补充审查执行所需字段
-- ---------------------------------------------------------------------------
ALTER TABLE public.review_tasks
  ADD COLUMN IF NOT EXISTS policy_text_hash text,
  ADD COLUMN IF NOT EXISTS policy_text_char_count integer,
  ADD COLUMN IF NOT EXISTS failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS retrieval_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS used_source_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.review_tasks
  DROP CONSTRAINT IF EXISTS review_tasks_overall_risk_check;

ALTER TABLE public.review_tasks
  ADD CONSTRAINT review_tasks_overall_risk_check CHECK (
    overall_risk IS NULL
    OR overall_risk IN (
      'low',
      'medium',
      'high',
      'uncertain',
      'analyzing',
      'not_generated',
      'insufficient_evidence'
    )
  );

ALTER TABLE public.review_tasks
  DROP CONSTRAINT IF EXISTS review_tasks_policy_text_char_count_check;

ALTER TABLE public.review_tasks
  ADD CONSTRAINT review_tasks_policy_text_char_count_check CHECK (
    policy_text_char_count IS NULL OR policy_text_char_count >= 0
  );

ALTER TABLE public.review_tasks
  DROP CONSTRAINT IF EXISTS review_tasks_retrieval_count_check;

ALTER TABLE public.review_tasks
  ADD CONSTRAINT review_tasks_retrieval_count_check CHECK (retrieval_count >= 0);

ALTER TABLE public.review_tasks
  DROP CONSTRAINT IF EXISTS review_tasks_used_source_count_check;

ALTER TABLE public.review_tasks
  ADD CONSTRAINT review_tasks_used_source_count_check CHECK (used_source_count >= 0);

-- ---------------------------------------------------------------------------
-- review_result_payloads：一任务一条结构化结果（unique task_id）
-- 保留 003 的 review_results 条款表，供历史兼容；新审查写入本表。
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_result_payloads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.review_tasks (id) ON DELETE CASCADE,
  result_json jsonb NOT NULL,
  citations_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary text NOT NULL,
  model_name text,
  generated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT review_result_payloads_task_id_unique UNIQUE (task_id)
);

CREATE INDEX IF NOT EXISTS review_result_payloads_task_id_idx
  ON public.review_result_payloads (task_id);

DROP TRIGGER IF EXISTS review_result_payloads_set_updated_at ON public.review_result_payloads;
CREATE TRIGGER review_result_payloads_set_updated_at
  BEFORE UPDATE ON public.review_result_payloads
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.review_result_payloads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "review_result_payloads_select_own_task" ON public.review_result_payloads;
CREATE POLICY "review_result_payloads_select_own_task"
  ON public.review_result_payloads
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_result_payloads.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_result_payloads_insert_own_task" ON public.review_result_payloads;
CREATE POLICY "review_result_payloads_insert_own_task"
  ON public.review_result_payloads
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_result_payloads.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_result_payloads_update_own_task" ON public.review_result_payloads;
CREATE POLICY "review_result_payloads_update_own_task"
  ON public.review_result_payloads
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_result_payloads.task_id
        AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_result_payloads.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_result_payloads_delete_own_task" ON public.review_result_payloads;
CREATE POLICY "review_result_payloads_delete_own_task"
  ON public.review_result_payloads
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_result_payloads.task_id
        AND t.user_id = auth.uid()
    )
  );

REVOKE ALL ON TABLE public.review_result_payloads FROM PUBLIC;
REVOKE ALL ON TABLE public.review_result_payloads FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.review_result_payloads TO authenticated;

-- ---------------------------------------------------------------------------
-- complete_review_task：原子完成（security invoker，受 RLS 约束）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_review_task(
  p_task_id uuid,
  p_result_json jsonb,
  p_citations_json jsonb,
  p_summary text,
  p_risk_level text,
  p_issue_count integer,
  p_citation_count integer,
  p_missing_fact_count integer,
  p_retrieval_count integer,
  p_used_source_count integer,
  p_model text,
  p_policy_text_hash text,
  p_policy_text_char_count integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_owner uuid;
  v_payload_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, status
  INTO v_owner, v_status
  FROM public.review_tasks
  WHERE id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'task not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  IF v_status <> 'processing' THEN
    RAISE EXCEPTION 'task not processing' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.review_result_payloads WHERE task_id = p_task_id
  ) THEN
    RAISE EXCEPTION 'result already exists' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.review_result_payloads (
    task_id,
    result_json,
    citations_json,
    summary,
    model_name,
    generated_at
  )
  VALUES (
    p_task_id,
    p_result_json,
    COALESCE(p_citations_json, '[]'::jsonb),
    p_summary,
    p_model,
    now()
  )
  RETURNING id INTO v_payload_id;

  UPDATE public.review_tasks
  SET
    status = 'completed',
    overall_risk = p_risk_level,
    overall_conclusion = p_summary,
    risk_clause_count = GREATEST(p_issue_count, 0),
    citation_count = GREATEST(p_citation_count, 0),
    missing_fact_count = GREATEST(p_missing_fact_count, 0),
    retrieval_count = GREATEST(p_retrieval_count, 0),
    used_source_count = GREATEST(p_used_source_count, 0),
    policy_text_hash = p_policy_text_hash,
    policy_text_char_count = p_policy_text_char_count,
    model_provider = 'DeepSeek',
    model_name = p_model,
    completed_at = now(),
    error_message = NULL,
    failed_at = NULL
  WHERE id = p_task_id;

  RETURN v_payload_id;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_review_task(
  uuid, jsonb, jsonb, text, text, integer, integer, integer, integer, integer, text, text, integer
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_review_task(
  uuid, jsonb, jsonb, text, text, integer, integer, integer, integer, integer, text, text, integer
) FROM anon;
GRANT EXECUTE ON FUNCTION public.complete_review_task(
  uuid, jsonb, jsonb, text, text, integer, integer, integer, integer, integer, text, text, integer
) TO authenticated;

-- ---------------------------------------------------------------------------
-- fail_review_task：标记失败（仅安全错误代码）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fail_review_task(
  p_task_id uuid,
  p_error_code text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_status text;
  v_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, status
  INTO v_owner, v_status
  FROM public.review_tasks
  WHERE id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'task not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  IF v_status = 'completed' THEN
    RAISE EXCEPTION 'cannot fail completed task' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.review_tasks
  SET
    status = 'failed',
    error_message = left(COALESCE(p_error_code, 'REVIEW_UNKNOWN_ERROR'), 128),
    failed_at = now(),
    completed_at = NULL
  WHERE id = p_task_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fail_review_task(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fail_review_task(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.fail_review_task(uuid, text) TO authenticated;
