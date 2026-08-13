-- 审查任务与风险分析结果表。
-- 可重复执行；不修改 system_health / 知识库表；不插入演示数据。
-- 复用已有 public.set_updated_at()（由 002_knowledge_core.sql 创建）。

-- ---------------------------------------------------------------------------
-- task_code 生成：REV-YYYYMMDD-XXXXXXXX（不依赖行数，避免暴露业务量）
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_review_task_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  date_part text;
  random_part text;
BEGIN
  date_part := to_char(timezone('utc', now()), 'YYYYMMDD');
  random_part := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  RETURN 'REV-' || date_part || '-' || random_part;
END;
$$;

-- ---------------------------------------------------------------------------
-- review_tasks：审查任务主表（不保存完整政策原文）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  task_code text NOT NULL DEFAULT public.generate_review_task_code(),
  policy_name text NOT NULL,
  issuing_authority text,
  policy_type text,
  status text NOT NULL DEFAULT 'draft',
  scope_status text,
  scope_reason text,
  overall_risk text,
  overall_conclusion text,
  risk_clause_count integer NOT NULL DEFAULT 0,
  missing_fact_count integer NOT NULL DEFAULT 0,
  citation_count integer NOT NULL DEFAULT 0,
  model_provider text,
  model_name text,
  prompt_version text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT review_tasks_task_code_unique UNIQUE (task_code),
  CONSTRAINT review_tasks_status_check CHECK (
    status IN (
      'draft',
      'processing',
      'completed',
      'needs_information',
      'failed'
    )
  ),
  CONSTRAINT review_tasks_scope_status_check CHECK (
    scope_status IS NULL
    OR scope_status IN ('in_scope', 'out_of_scope', 'uncertain')
  ),
  CONSTRAINT review_tasks_overall_risk_check CHECK (
    overall_risk IS NULL
    OR overall_risk IN (
      'low',
      'medium',
      'high',
      'uncertain',
      'analyzing',
      'not_generated'
    )
  ),
  CONSTRAINT review_tasks_risk_clause_count_check CHECK (risk_clause_count >= 0),
  CONSTRAINT review_tasks_missing_fact_count_check CHECK (missing_fact_count >= 0),
  CONSTRAINT review_tasks_citation_count_check CHECK (citation_count >= 0)
);

CREATE INDEX IF NOT EXISTS review_tasks_user_id_idx
  ON public.review_tasks (user_id);

CREATE INDEX IF NOT EXISTS review_tasks_created_at_idx
  ON public.review_tasks (created_at);

CREATE INDEX IF NOT EXISTS review_tasks_status_idx
  ON public.review_tasks (status);

CREATE INDEX IF NOT EXISTS review_tasks_overall_risk_idx
  ON public.review_tasks (overall_risk);

DROP TRIGGER IF EXISTS review_tasks_set_updated_at ON public.review_tasks;
CREATE TRIGGER review_tasks_set_updated_at
  BEFORE UPDATE ON public.review_tasks
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.review_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "review_tasks_select_own" ON public.review_tasks;
CREATE POLICY "review_tasks_select_own"
  ON public.review_tasks
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "review_tasks_insert_own" ON public.review_tasks;
CREATE POLICY "review_tasks_insert_own"
  ON public.review_tasks
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "review_tasks_update_own" ON public.review_tasks;
CREATE POLICY "review_tasks_update_own"
  ON public.review_tasks
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "review_tasks_delete_own" ON public.review_tasks;
CREATE POLICY "review_tasks_delete_own"
  ON public.review_tasks
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- review_results：逐条风险条款分析结果
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.review_tasks (id) ON DELETE CASCADE,
  sequence_number integer NOT NULL,
  original_clause text NOT NULL,
  risk_type text NOT NULL,
  review_category text,
  risk_level text NOT NULL,
  analysis text,
  legal_basis text,
  exception_analysis text,
  missing_facts text[] NOT NULL DEFAULT '{}'::text[],
  revision_suggestion text,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT review_results_task_sequence_unique UNIQUE (task_id, sequence_number),
  CONSTRAINT review_results_sequence_number_check CHECK (sequence_number > 0),
  CONSTRAINT review_results_risk_level_check CHECK (
    risk_level IN ('low', 'medium', 'high', 'uncertain')
  )
);

CREATE INDEX IF NOT EXISTS review_results_task_id_idx
  ON public.review_results (task_id);

CREATE INDEX IF NOT EXISTS review_results_risk_level_idx
  ON public.review_results (risk_level);

DROP TRIGGER IF EXISTS review_results_set_updated_at ON public.review_results;
CREATE TRIGGER review_results_set_updated_at
  BEFORE UPDATE ON public.review_results
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.review_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "review_results_select_own_task" ON public.review_results;
CREATE POLICY "review_results_select_own_task"
  ON public.review_results
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_results.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_results_insert_own_task" ON public.review_results;
CREATE POLICY "review_results_insert_own_task"
  ON public.review_results
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_results.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_results_update_own_task" ON public.review_results;
CREATE POLICY "review_results_update_own_task"
  ON public.review_results
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_results.task_id
        AND t.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_results.task_id
        AND t.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "review_results_delete_own_task" ON public.review_results;
CREATE POLICY "review_results_delete_own_task"
  ON public.review_results
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.review_tasks t
      WHERE t.id = review_results.task_id
        AND t.user_id = auth.uid()
    )
  );

-- 登录用户的审查任务应通过应用或带有效用户会话的客户端创建。
-- 不要在SQL Editor中随意填写auth.users用户ID制作演示数据。
-- 本 migration 不插入任何审查任务或结果行；初始记录数为 0 属正常。
