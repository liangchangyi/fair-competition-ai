-- 系统健康检查表：仅用于验证应用与 Supabase 的最小连接，不承载业务数据。
CREATE TABLE IF NOT EXISTS public.system_health (
  id integer PRIMARY KEY,
  status text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 插入一条可重复执行的测试记录。
INSERT INTO public.system_health (id, status, updated_at)
VALUES (1, 'ok', now())
ON CONFLICT (id) DO UPDATE
SET
  status = EXCLUDED.status,
  updated_at = EXCLUDED.updated_at;

-- 启用行级安全：默认拒绝，仅通过明确策略授权。
ALTER TABLE public.system_health ENABLE ROW LEVEL SECURITY;

-- 只读策略：允许匿名与已登录角色读取健康检查记录，禁止写入。
DROP POLICY IF EXISTS "system_health_select_anon" ON public.system_health;
CREATE POLICY "system_health_select_anon"
  ON public.system_health
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "system_health_select_authenticated" ON public.system_health;
CREATE POLICY "system_health_select_authenticated"
  ON public.system_health
  FOR SELECT
  TO authenticated
  USING (true);

-- 收紧权限：仅授予读取，不授予插入、更新、删除。
REVOKE ALL ON TABLE public.system_health FROM PUBLIC;
GRANT SELECT ON TABLE public.system_health TO anon, authenticated;
