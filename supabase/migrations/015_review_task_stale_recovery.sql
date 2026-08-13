-- 孤立审查任务恢复：将超过阈值仍处于 draft/processing 且无完整结果的任务标记为 failed。
-- draft 在应用层映射为 pending；阈值固定 15 分钟（与 stale-review-task-threshold.ts 一致）。
-- 可重复执行；不删除任务或审查结果。

CREATE OR REPLACE FUNCTION public.fail_stale_review_tasks()
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  WITH stale AS (
    SELECT t.id
    FROM public.review_tasks t
    WHERE t.user_id = v_uid
      AND t.status IN ('draft', 'processing')
      AND COALESCE(t.updated_at, t.started_at, t.created_at)
        < (now() - interval '15 minutes')
      AND NOT EXISTS (
        SELECT 1
        FROM public.review_result_payloads p
        WHERE p.task_id = t.id
      )
    FOR UPDATE OF t
  ),
  marked AS (
    UPDATE public.review_tasks rt
    SET
      status = 'failed',
      error_message = 'REVIEW_TASK_STALE',
      failed_at = now(),
      completed_at = NULL
    FROM stale
    WHERE rt.id = stale.id
    RETURNING rt.id
  )
  SELECT count(*)::integer INTO v_count FROM marked;

  RETURN COALESCE(v_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.fail_stale_review_tasks() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fail_stale_review_tasks() FROM anon;
GRANT EXECUTE ON FUNCTION public.fail_stale_review_tasks() TO authenticated;
