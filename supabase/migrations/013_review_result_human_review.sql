-- 人工复核状态与意见：挂在 review_result_payloads（一任务一条结构化结果）。
-- 检查确认：003 的 review_results 为逐条风险条款表，不适合存放任务级复核状态。
-- 可重复执行；不修改 result_json / citations_json；不插入演示数据。

ALTER TABLE public.review_result_payloads
  ADD COLUMN IF NOT EXISTS human_review_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS human_review_note text,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.review_result_payloads
  DROP CONSTRAINT IF EXISTS review_result_payloads_human_review_status_check;

ALTER TABLE public.review_result_payloads
  ADD CONSTRAINT review_result_payloads_human_review_status_check CHECK (
    human_review_status IN ('pending', 'confirmed', 'needs_revision')
  );

ALTER TABLE public.review_result_payloads
  DROP CONSTRAINT IF EXISTS review_result_payloads_human_review_note_check;

ALTER TABLE public.review_result_payloads
  ADD CONSTRAINT review_result_payloads_human_review_note_check CHECK (
    human_review_note IS NULL OR char_length(human_review_note) <= 2000
  );

-- 已有行若缺省值异常则回填
UPDATE public.review_result_payloads
SET human_review_status = 'pending'
WHERE human_review_status IS NULL
   OR human_review_status NOT IN ('pending', 'confirmed', 'needs_revision');

CREATE OR REPLACE FUNCTION public.update_review_human_status(
  p_task_id uuid,
  p_status text,
  p_note text DEFAULT NULL
)
RETURNS TABLE (
  task_id uuid,
  human_review_status text,
  human_review_note text,
  reviewed_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_task_status text;
  v_note text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_task_id IS NULL THEN
    RAISE EXCEPTION 'task not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_status IS NULL
     OR p_status NOT IN ('pending', 'confirmed', 'needs_revision')
  THEN
    RAISE EXCEPTION 'invalid human review status' USING ERRCODE = 'P0001';
  END IF;

  v_note := NULLIF(btrim(COALESCE(p_note, '')), '');
  IF v_note IS NOT NULL AND char_length(v_note) > 2000 THEN
    RAISE EXCEPTION 'human review note too long' USING ERRCODE = 'P0001';
  END IF;

  SELECT t.user_id, t.status
  INTO v_owner, v_task_status
  FROM public.review_tasks t
  WHERE t.id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'task not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  IF v_task_status <> 'completed' THEN
    RAISE EXCEPTION 'task not completed' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.review_result_payloads p
    WHERE p.task_id = p_task_id
  ) THEN
    RAISE EXCEPTION 'result not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.review_result_payloads p
  SET
    human_review_status = p_status,
    human_review_note = v_note,
    reviewed_at = CASE
      WHEN p_status IN ('confirmed', 'needs_revision') THEN now()
      ELSE NULL
    END,
    updated_at = now()
  WHERE p.task_id = p_task_id;

  RETURN QUERY
  SELECT
    p.task_id,
    p.human_review_status,
    p.human_review_note,
    p.reviewed_at,
    p.updated_at
  FROM public.review_result_payloads p
  WHERE p.task_id = p_task_id;
END;
$$;

REVOKE ALL ON FUNCTION public.update_review_human_status(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_review_human_status(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.update_review_human_status(uuid, text, text) TO authenticated;
