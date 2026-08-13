-- 知识库管理员角色与 document_chunks 受控写入。
-- 可重复执行；不修改 001–004 已执行对象；不自动插入管理员。

-- ---------------------------------------------------------------------------
-- user_roles：用户角色（管理员须在 SQL Editor 手工授予）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'user',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_roles_user_role_unique UNIQUE (user_id, role),
  CONSTRAINT user_roles_role_check CHECK (role IN ('knowledge_admin', 'user'))
);

CREATE INDEX IF NOT EXISTS user_roles_user_id_idx
  ON public.user_roles (user_id);

DROP TRIGGER IF EXISTS user_roles_set_updated_at ON public.user_roles;
CREATE TRIGGER user_roles_set_updated_at
  BEFORE UPDATE ON public.user_roles
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_roles_select_own" ON public.user_roles;
CREATE POLICY "user_roles_select_own"
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON TABLE public.user_roles FROM PUBLIC;
GRANT SELECT ON TABLE public.user_roles TO authenticated;

-- ---------------------------------------------------------------------------
-- is_knowledge_admin：仅检查当前 auth.uid()，不接受客户端传入 user_id
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_knowledge_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'knowledge_admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_knowledge_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_knowledge_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- document_chunks：保留已有 SELECT；新增管理员 INSERT；不开放 UPDATE/DELETE
-- ---------------------------------------------------------------------------
GRANT INSERT ON TABLE public.document_chunks TO authenticated;

DROP POLICY IF EXISTS "document_chunks_insert_knowledge_admin"
  ON public.document_chunks;
CREATE POLICY "document_chunks_insert_knowledge_admin"
  ON public.document_chunks
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_knowledge_admin() = true);

-- 请先在 Authentication → Users 中找到自己的用户 UUID。
-- 然后在 SQL Editor 中手工执行：
-- insert into public.user_roles (user_id, role)
-- values ('这里填写当前用户UUID', 'knowledge_admin')
-- on conflict (user_id, role) do nothing;
-- 不得把任何真实用户 UUID 写入本 migration 或 Git 仓库。
