-- 人工复核审计事件：每次复核新增一条，不覆盖历史；不修改 AI 结构化结果。
-- 可重复执行；不插入演示数据；不删除 review_result_payloads 现有人工复核字段。

CREATE TABLE IF NOT EXISTS public.human_review_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_task_id uuid NOT NULL REFERENCES public.review_tasks (id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  previous_status text,
  new_status text NOT NULL,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT human_review_events_new_status_check CHECK (
    new_status IN ('pending', 'confirmed', 'needs_revision')
  ),
  CONSTRAINT human_review_events_previous_status_check CHECK (
    previous_status IS NULL
    OR previous_status IN ('pending', 'confirmed', 'needs_revision')
  ),
  CONSTRAINT human_review_events_comment_check CHECK (
    comment IS NULL OR char_length(comment) <= 2000
  )
);

CREATE INDEX IF NOT EXISTS human_review_events_task_created_idx
  ON public.human_review_events (review_task_id, created_at DESC);

ALTER TABLE public.human_review_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "human_review_events_select_own_task" ON public.human_review_events;
CREATE POLICY "human_review_events_select_own_task"
  ON public.human_review_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = human_review_events.review_task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "human_review_events_insert_own_task" ON public.human_review_events;
CREATE POLICY "human_review_events_insert_own_task"
  ON public.human_review_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = human_review_events.review_task_id
        AND t.user_id = auth.uid()
    )
  );

REVOKE ALL ON TABLE public.human_review_events FROM PUBLIC;
REVOKE ALL ON TABLE public.human_review_events FROM anon;
GRANT SELECT, INSERT ON TABLE public.human_review_events TO authenticated;

DROP FUNCTION IF EXISTS public.update_review_human_status(uuid, text, text);

CREATE OR REPLACE FUNCTION public.update_review_human_status(
  p_task_id uuid,
  p_status text,
  p_note text DEFAULT NULL,
  p_expected_previous_status text DEFAULT NULL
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
  v_current_status text;
  v_previous_status text;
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

  IF p_expected_previous_status IS NOT NULL
     AND p_expected_previous_status NOT IN ('pending', 'confirmed', 'needs_revision')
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

  SELECT p.human_review_status
  INTO v_current_status
  FROM public.review_result_payloads p
  WHERE p.task_id = p_task_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'result not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_expected_previous_status IS NOT NULL
     AND v_current_status IS DISTINCT FROM p_expected_previous_status
  THEN
    RAISE EXCEPTION 'human review conflict' USING ERRCODE = 'P0001';
  END IF;

  v_previous_status := v_current_status;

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

  INSERT INTO public.human_review_events (
    review_task_id,
    user_id,
    previous_status,
    new_status,
    comment
  )
  VALUES (
    p_task_id,
    v_uid,
    v_previous_status,
    p_status,
    v_note
  );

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

REVOKE ALL ON FUNCTION public.update_review_human_status(uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_review_human_status(uuid, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.update_review_human_status(uuid, text, text, text) TO authenticated;
