-- 安全更新政策文件解析状态：仅允许修改 parse_status / parse_error_code / updated_at。
-- 可重复执行；不修改 010/011；不写入正文；不改动 Storage。

CREATE OR REPLACE FUNCTION public.update_policy_file_parse_status(
  p_file_id uuid,
  p_parse_status text,
  p_parse_error_code text DEFAULT NULL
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
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_parse_status IS NULL
     OR p_parse_status NOT IN ('pending', 'completed', 'failed', 'unsupported')
  THEN
    RAISE EXCEPTION 'invalid parse status' USING ERRCODE = 'P0001';
  END IF;

  IF p_parse_status = 'completed' AND p_parse_error_code IS NOT NULL THEN
    RAISE EXCEPTION 'invalid parse error code' USING ERRCODE = 'P0001';
  END IF;

  IF p_parse_status IN ('failed', 'unsupported')
     AND (
       p_parse_error_code IS NULL
       OR length(trim(p_parse_error_code)) = 0
       OR length(p_parse_error_code) > 128
     )
  THEN
    RAISE EXCEPTION 'invalid parse error code' USING ERRCODE = 'P0001';
  END IF;

  IF p_parse_status = 'pending' AND p_parse_error_code IS NOT NULL THEN
    RAISE EXCEPTION 'invalid parse error code' USING ERRCODE = 'P0001';
  END IF;

  SELECT pf.user_id
  INTO v_owner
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

  UPDATE public.policy_files pf
  SET
    parse_status = p_parse_status,
    parse_error_code = CASE
      WHEN p_parse_status = 'completed' THEN NULL
      WHEN p_parse_status = 'pending' THEN NULL
      ELSE left(trim(p_parse_error_code), 128)
    END,
    updated_at = now()
  WHERE pf.id = p_file_id
    AND pf.user_id = v_uid
    AND pf.deleted_at IS NULL;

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

REVOKE ALL ON FUNCTION public.update_policy_file_parse_status(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.update_policy_file_parse_status(uuid, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.update_policy_file_parse_status(uuid, text, text) TO authenticated;
