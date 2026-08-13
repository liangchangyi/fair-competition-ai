-- 政策文件私有Storage与元数据表。
-- 可重复执行；不修改已执行 migration；不插入演示数据；不保存文件正文。

-- ---------------------------------------------------------------------------
-- policy_files：文件元数据（正文存于 Storage，不在 Postgres）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.policy_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  review_task_id uuid NULL REFERENCES public.review_tasks (id) ON DELETE SET NULL,
  bucket_id text NOT NULL DEFAULT 'policy-files',
  object_path text NOT NULL,
  original_filename text NOT NULL,
  stored_filename text NOT NULL,
  mime_type text NOT NULL,
  file_extension text NOT NULL,
  size_bytes bigint NOT NULL,
  sha256 text NOT NULL,
  upload_status text NOT NULL DEFAULT 'pending',
  parse_status text NOT NULL DEFAULT 'not_started',
  parse_error_code text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz NULL,
  CONSTRAINT policy_files_object_path_unique UNIQUE (object_path),
  CONSTRAINT policy_files_bucket_id_check CHECK (bucket_id = 'policy-files'),
  CONSTRAINT policy_files_size_bytes_check CHECK (
    size_bytes > 0 AND size_bytes <= 20971520
  ),
  CONSTRAINT policy_files_sha256_check CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  CONSTRAINT policy_files_original_filename_check CHECK (
    char_length(original_filename) BETWEEN 1 AND 255
  ),
  CONSTRAINT policy_files_stored_filename_check CHECK (
    char_length(stored_filename) BETWEEN 1 AND 255
  ),
  CONSTRAINT policy_files_upload_status_check CHECK (
    upload_status IN ('pending', 'uploaded', 'failed', 'deleted')
  ),
  CONSTRAINT policy_files_parse_status_check CHECK (
    parse_status IN ('not_started', 'pending', 'completed', 'failed', 'unsupported')
  ),
  CONSTRAINT policy_files_extension_check CHECK (
    file_extension IN ('pdf', 'docx', 'doc', 'txt', 'md')
  )
);

CREATE INDEX IF NOT EXISTS policy_files_user_id_idx
  ON public.policy_files (user_id);

CREATE INDEX IF NOT EXISTS policy_files_review_task_id_idx
  ON public.policy_files (review_task_id);

CREATE INDEX IF NOT EXISTS policy_files_created_at_idx
  ON public.policy_files (created_at DESC);

CREATE INDEX IF NOT EXISTS policy_files_upload_status_idx
  ON public.policy_files (upload_status);

DROP TRIGGER IF EXISTS policy_files_set_updated_at ON public.policy_files;
CREATE TRIGGER policy_files_set_updated_at
  BEFORE UPDATE ON public.policy_files
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

-- 禁止客户端修改不可变元数据字段
CREATE OR REPLACE FUNCTION public.policy_files_protect_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.bucket_id IS DISTINCT FROM OLD.bucket_id
     OR NEW.object_path IS DISTINCT FROM OLD.object_path
     OR NEW.sha256 IS DISTINCT FROM OLD.sha256
     OR NEW.size_bytes IS DISTINCT FROM OLD.size_bytes
     OR NEW.stored_filename IS DISTINCT FROM OLD.stored_filename
  THEN
    RAISE EXCEPTION 'immutable policy_files fields cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS policy_files_protect_immutable ON public.policy_files;
CREATE TRIGGER policy_files_protect_immutable
  BEFORE UPDATE ON public.policy_files
  FOR EACH ROW
  EXECUTE PROCEDURE public.policy_files_protect_immutable();

ALTER TABLE public.policy_files ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "policy_files_select_own" ON public.policy_files;
CREATE POLICY "policy_files_select_own"
  ON public.policy_files
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() AND deleted_at IS NULL);

DROP POLICY IF EXISTS "policy_files_insert_own" ON public.policy_files;
CREATE POLICY "policy_files_insert_own"
  ON public.policy_files
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      review_task_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.review_tasks t
        WHERE t.id = review_task_id
          AND t.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "policy_files_update_own" ON public.policy_files;
CREATE POLICY "policy_files_update_own"
  ON public.policy_files
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

REVOKE ALL ON TABLE public.policy_files FROM PUBLIC;
REVOKE ALL ON TABLE public.policy_files FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.policy_files TO authenticated;

-- ---------------------------------------------------------------------------
-- Storage Bucket：policy-files（私有）
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'policy-files',
  'policy-files',
  false,
  20971520,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/plain',
    'text/markdown'
  ]::text[]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- storage.objects RLS（仅当前用户目录）
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "policy_files_storage_insert_own" ON storage.objects;
CREATE POLICY "policy_files_storage_insert_own"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'policy-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "policy_files_storage_select_own" ON storage.objects;
CREATE POLICY "policy_files_storage_select_own"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'policy-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "policy_files_storage_delete_own" ON storage.objects;
CREATE POLICY "policy_files_storage_delete_own"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'policy-files'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- register_policy_file：登记 pending 元数据并返回安全路径
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_policy_file(
  p_original_filename text,
  p_mime_type text,
  p_file_extension text,
  p_size_bytes bigint,
  p_sha256 text,
  p_review_task_id uuid DEFAULT NULL
)
RETURNS TABLE (
  file_id uuid,
  object_path text,
  stored_filename text,
  bucket_id text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid := gen_random_uuid();
  v_ext text;
  v_stored text;
  v_path text;
  v_year text;
  v_month text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_original_filename IS NULL
     OR char_length(trim(p_original_filename)) < 1
     OR char_length(p_original_filename) > 255 THEN
    RAISE EXCEPTION 'invalid filename' USING ERRCODE = '22023';
  END IF;

  IF p_original_filename ~* '(\.\.|[\\/\x00-\x1f])' THEN
    RAISE EXCEPTION 'invalid filename' USING ERRCODE = '22023';
  END IF;

  IF p_size_bytes IS NULL OR p_size_bytes <= 0 OR p_size_bytes > 20971520 THEN
    RAISE EXCEPTION 'invalid size' USING ERRCODE = '22023';
  END IF;

  IF p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'invalid sha256' USING ERRCODE = '22023';
  END IF;

  v_ext := lower(trim(both '.' from coalesce(p_file_extension, '')));
  IF v_ext NOT IN ('pdf', 'docx', 'doc', 'txt', 'md') THEN
    RAISE EXCEPTION 'invalid extension' USING ERRCODE = '22023';
  END IF;

  IF p_mime_type IS NULL OR p_mime_type NOT IN (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'text/plain',
    'text/markdown'
  ) THEN
    RAISE EXCEPTION 'invalid mime' USING ERRCODE = '22023';
  END IF;

  IF p_review_task_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = p_review_task_id
        AND t.user_id = v_uid
    ) THEN
      RAISE EXCEPTION 'review task not found' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  v_stored := replace(gen_random_uuid()::text, '-', '') || '.' || v_ext;
  v_year := to_char(timezone('utc', now()), 'YYYY');
  v_month := to_char(timezone('utc', now()), 'MM');
  v_path := v_uid::text || '/' || v_year || '/' || v_month || '/' || v_id::text || '/' || v_stored;

  INSERT INTO public.policy_files (
    id,
    user_id,
    review_task_id,
    bucket_id,
    object_path,
    original_filename,
    stored_filename,
    mime_type,
    file_extension,
    size_bytes,
    sha256,
    upload_status,
    parse_status
  )
  VALUES (
    v_id,
    v_uid,
    p_review_task_id,
    'policy-files',
    v_path,
    trim(p_original_filename),
    v_stored,
    p_mime_type,
    v_ext,
    p_size_bytes,
    p_sha256,
    'pending',
    'not_started'
  );

  file_id := v_id;
  object_path := v_path;
  stored_filename := v_stored;
  bucket_id := 'policy-files';
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.register_policy_file(text, text, text, bigint, text, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- mark_policy_file_uploaded
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_policy_file_uploaded(
  p_file_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_status text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, upload_status
  INTO v_owner, v_status
  FROM public.policy_files
  WHERE id = p_file_id
    AND deleted_at IS NULL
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

  UPDATE public.policy_files
  SET upload_status = 'uploaded'
  WHERE id = p_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_policy_file_uploaded(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_policy_file_uploaded(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_policy_file_uploaded(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- mark_policy_file_failed
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_policy_file_failed(
  p_file_id uuid,
  p_safe_error_code text
)
RETURNS void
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

  SELECT user_id
  INTO v_owner
  FROM public.policy_files
  WHERE id = p_file_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'file not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  UPDATE public.policy_files
  SET
    upload_status = 'failed',
    parse_error_code = left(COALESCE(p_safe_error_code, 'FILE_UPLOAD_FAILED'), 128)
  WHERE id = p_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_policy_file_failed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_policy_file_failed(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.mark_policy_file_failed(uuid, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- soft_delete_policy_file
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.soft_delete_policy_file(
  p_file_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_parse text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  SELECT user_id, parse_status
  INTO v_owner, v_parse
  FROM public.policy_files
  WHERE id = p_file_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'file not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  IF v_parse = 'pending' THEN
    RAISE EXCEPTION 'file parse in progress' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.policy_files
  SET
    upload_status = 'deleted',
    deleted_at = now()
  WHERE id = p_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_policy_file(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.soft_delete_policy_file(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_policy_file(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- link_policy_file_to_review_task
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.link_policy_file_to_review_task(
  p_file_id uuid,
  p_review_task_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_deleted timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  IF p_review_task_id IS NULL THEN
    RAISE EXCEPTION 'invalid review task' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.review_tasks t
    WHERE t.id = p_review_task_id
      AND t.user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'review task not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT user_id, deleted_at
  INTO v_owner, v_deleted
  FROM public.policy_files
  WHERE id = p_file_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'file not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner <> v_uid OR v_deleted IS NOT NULL THEN
    RAISE EXCEPTION 'permission denied' USING ERRCODE = '42501';
  END IF;

  UPDATE public.policy_files
  SET review_task_id = p_review_task_id
  WHERE id = p_file_id;
END;
$$;

REVOKE ALL ON FUNCTION public.link_policy_file_to_review_task(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.link_policy_file_to_review_task(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.link_policy_file_to_review_task(uuid, uuid) TO authenticated;
