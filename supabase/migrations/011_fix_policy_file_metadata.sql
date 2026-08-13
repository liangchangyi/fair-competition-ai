-- 修复 mark_policy_file_uploaded：状态更新后直接返回安全元数据。
-- 可重复执行；不修改 010；不删除 Bucket / Storage 策略；不改动已有表数据。

-- 返回类型从 void 变为 TABLE，需先删除旧签名再重建
DROP FUNCTION IF EXISTS public.mark_policy_file_uploaded(uuid);

CREATE FUNCTION public.mark_policy_file_uploaded(
  p_file_id uuid
)
RETURNS TABLE (
  id uuid,
  review_task_id uuid,
  original_filename text,
  mime_type text,
  file_extension text,
  size_bytes bigint,
  upload_status text,
  parse_status text,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT pf.user_id, pf.upload_status
  INTO v_owner, v_status
  FROM public.policy_files pf
  WHERE pf.id = p_file_id
    AND pf.deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'file not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'invalid status transition' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.policy_files pf
  SET upload_status = 'uploaded'
  WHERE pf.id = p_file_id;

  RETURN QUERY
  SELECT
    pf.id,
    pf.review_task_id,
    pf.original_filename,
    pf.mime_type,
    pf.file_extension,
    pf.size_bytes,
    pf.upload_status,
    pf.parse_status,
    pf.created_at,
    pf.updated_at
  FROM public.policy_files pf
  WHERE pf.id = p_file_id
    AND pf.user_id = v_uid
    AND pf.deleted_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_policy_file_uploaded(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_policy_file_uploaded(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_policy_file_uploaded(uuid) TO authenticated;

-- 确保 SELECT 策略允许当前用户读取自己的未删除记录
DROP POLICY IF EXISTS "policy_files_select_own" ON public.policy_files;
CREATE POLICY "policy_files_select_own"
  ON public.policy_files
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() AND deleted_at IS NULL);

-- 同步确认相关函数权限（与真实签名一致）
REVOKE ALL ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_policy_file_failed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_policy_file_failed(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_policy_file_failed(uuid, text) TO authenticated;
