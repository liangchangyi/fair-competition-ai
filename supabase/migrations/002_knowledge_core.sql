-- 知识库核心表：规范文件、演示案例、人工审查规则。
-- 可重复执行；不修改 system_health 表。

-- ---------------------------------------------------------------------------
-- 通用：updated_at 自动更新函数
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- documents：法律法规与其他规范文件元数据
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  document_type text NOT NULL,
  issuing_authority text,
  publish_date date,
  effective_date date,
  expiry_date date,
  validity_status text NOT NULL,
  source_url text,
  article_count integer,
  processing_status text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_title_unique UNIQUE (title),
  CONSTRAINT documents_validity_status_check CHECK (
    validity_status IN (
      'effective',
      'repealed',
      'pending_verification',
      'historical'
    )
  ),
  CONSTRAINT documents_processing_status_check CHECK (
    processing_status IN (
      'completed',
      'pending',
      'verification_required',
      'historical_only'
    )
  )
);

CREATE INDEX IF NOT EXISTS documents_title_idx
  ON public.documents (title);

CREATE INDEX IF NOT EXISTS documents_validity_status_idx
  ON public.documents (validity_status);

DROP TRIGGER IF EXISTS documents_set_updated_at ON public.documents;
CREATE TRIGGER documents_set_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "documents_select_anon" ON public.documents;
CREATE POLICY "documents_select_anon"
  ON public.documents
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "documents_select_authenticated" ON public.documents;
CREATE POLICY "documents_select_authenticated"
  ON public.documents
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.documents FROM PUBLIC;
GRANT SELECT ON TABLE public.documents TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- cases：官方公开案例结构化信息（当前种子为演示数据）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  publishing_authority text,
  policy_type text NOT NULL,
  policy_clause text,
  risk_type text NOT NULL,
  applicable_rule text,
  conclusion text,
  rectification text,
  publish_date date,
  source_url text,
  source_status text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cases_title_unique UNIQUE (title)
);

CREATE INDEX IF NOT EXISTS cases_risk_type_idx
  ON public.cases (risk_type);

DROP TRIGGER IF EXISTS cases_set_updated_at ON public.cases;
CREATE TRIGGER cases_set_updated_at
  BEFORE UPDATE ON public.cases
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cases_select_anon" ON public.cases;
CREATE POLICY "cases_select_anon"
  ON public.cases
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "cases_select_authenticated" ON public.cases;
CREATE POLICY "cases_select_authenticated"
  ON public.cases
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.cases FROM PUBLIC;
GRANT SELECT ON TABLE public.cases TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- review_rules：人工整理的公平竞争审查规则
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.review_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code text NOT NULL,
  rule_name text NOT NULL,
  review_category text NOT NULL,
  risk_type text NOT NULL,
  default_risk_level text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}'::text[],
  prohibited_conduct text,
  conditions text,
  exceptions text,
  required_facts text[] NOT NULL DEFAULT '{}'::text[],
  revision_guidance text,
  legal_basis text,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT review_rules_rule_code_unique UNIQUE (rule_code),
  CONSTRAINT review_rules_status_check CHECK (
    status IN ('enabled', 'draft', 'needs_review', 'disabled')
  )
);

CREATE INDEX IF NOT EXISTS review_rules_rule_code_idx
  ON public.review_rules (rule_code);

CREATE INDEX IF NOT EXISTS review_rules_review_category_idx
  ON public.review_rules (review_category);

DROP TRIGGER IF EXISTS review_rules_set_updated_at ON public.review_rules;
CREATE TRIGGER review_rules_set_updated_at
  BEFORE UPDATE ON public.review_rules
  FOR EACH ROW
  EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.review_rules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "review_rules_select_anon" ON public.review_rules;
CREATE POLICY "review_rules_select_anon"
  ON public.review_rules
  FOR SELECT
  TO anon
  USING (true);

DROP POLICY IF EXISTS "review_rules_select_authenticated" ON public.review_rules;
CREATE POLICY "review_rules_select_authenticated"
  ON public.review_rules
  FOR SELECT
  TO authenticated
  USING (true);

REVOKE ALL ON TABLE public.review_rules FROM PUBLIC;
GRANT SELECT ON TABLE public.review_rules TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 演示种子数据（可重复执行）
-- ---------------------------------------------------------------------------

-- documents：5 条规范元数据
INSERT INTO public.documents (
  title,
  document_type,
  issuing_authority,
  publish_date,
  effective_date,
  expiry_date,
  validity_status,
  source_url,
  article_count,
  processing_status,
  notes
)
VALUES
  (
    '中华人民共和国反垄断法',
    '法律',
    '全国人民代表大会常务委员会',
    NULL,
    '2022-08-01',
    NULL,
    'effective',
    NULL,
    70,
    'completed',
    '演示数据。发布日期待人工核验；条文数量与生效日期应以官方正式文本为准。'
  ),
  (
    '公平竞争审查条例',
    '行政法规',
    '国务院',
    NULL,
    '2024-08-01',
    NULL,
    'effective',
    NULL,
    27,
    'completed',
    '演示数据。发布日期待人工核验；效力状态与生效日期应以官方公布为准。'
  ),
  (
    '公平竞争审查条例实施办法',
    '部门规章',
    '国家市场监督管理总局',
    NULL,
    '2025-04-20',
    NULL,
    'effective',
    NULL,
    NULL,
    'completed',
    '演示数据。条文数量待人工核验，应以正式文本为准。'
  ),
  (
    '招标投标领域公平竞争审查规则',
    '部门规范',
    '相关主管部门',
    NULL,
    NULL,
    NULL,
    'pending_verification',
    NULL,
    NULL,
    'verification_required',
    '演示数据。制定机关、生效日期与条文内容待人工核验。'
  ),
  (
    '历史公平竞争审查制度文件',
    '历史文件',
    '相关部门',
    NULL,
    NULL,
    NULL,
    'repealed',
    NULL,
    NULL,
    'historical_only',
    '演示数据。已废止或历史文件，仅供历史研究，不得作为现行审查依据。发布与生效日期待人工核验。'
  )
ON CONFLICT (title) DO NOTHING;

-- cases：3 条界面演示案例（非已核验真实案例）
INSERT INTO public.cases (
  title,
  publishing_authority,
  policy_type,
  policy_clause,
  risk_type,
  applicable_rule,
  conclusion,
  rectification,
  publish_date,
  source_url,
  source_status,
  notes
)
VALUES
  (
    '某地限定本地注册企业获得财政奖励案',
    '市场监管部门',
    '财政奖励',
    '申请产业扶持资金的企业须在本地注册并持续经营一定年限。',
    '注册地差别待遇',
    '不得无正当依据将本地注册作为取得财政奖励的必要条件。',
    '已整改',
    '删除本地注册作为申请必要条件，改为客观绩效标准。',
    '2025-01-15',
    NULL,
    'demo_unverified',
    '界面演示数据，尚未进行真实案例来源核验'
  ),
  (
    '某政府采购项目设置本地业绩加分案',
    '市场监管部门',
    '政府采购',
    '对本地区既往项目业绩给予额外加分。',
    '本地业绩限制',
    '不得以本地业绩限制外地经营者平等参与采购竞争。',
    '已修改',
    '取消属地业绩加分，按统一评分标准评审。',
    '2024-11-20',
    NULL,
    'demo_unverified',
    '界面演示数据，尚未进行真实案例来源核验'
  ),
  (
    '某招商政策将地方经济贡献作为奖励条件案',
    '市场监管部门',
    '招商引资',
    '按地方经济贡献比例给予专项奖励，且限定本地纳税关系。',
    '选择性财政奖励',
    '不得无正当依据将地方经济贡献作为唯一奖励计算依据。',
    '已清理',
    '清理属地贡献挂钩条款，改为公开透明的产业支持标准。',
    '2024-09-12',
    NULL,
    'demo_unverified',
    '界面演示数据，尚未进行真实案例来源核验'
  )
ON CONFLICT (title) DO NOTHING;

-- review_rules：4 条人工审查规则
INSERT INTO public.review_rules (
  rule_code,
  rule_name,
  review_category,
  risk_type,
  default_risk_level,
  keywords,
  prohibited_conduct,
  conditions,
  exceptions,
  required_facts,
  revision_guidance,
  legal_basis,
  status
)
VALUES
  (
    'R001',
    '本地注册条件审查规则',
    '市场准入和退出',
    '注册地差别待遇',
    '较高',
    ARRAY['本地注册', '注册地', '设立分支机构']::text[],
    '将经营者在特定区域注册作为获取政策支持或市场准入的必要条件。',
    '涉及财政支持、准入许可、资格认定等政策措施。',
    '具有法律、行政法规依据或者经国务院批准的情形需单独核实。',
    ARRAY['制定依据', '适用对象', '是否存在更小限制的替代方案']::text[],
    '删除属地注册必要条件，改为与政策目标客观关联的条件。',
    '公平竞争审查条例（演示关联，待人工核验）',
    'enabled'
  ),
  (
    'R002',
    '本地纳税条件审查规则',
    '影响生产经营成本',
    '本地纳税条件',
    '较高',
    ARRAY['本地纳税', '地方经济贡献', '税收贡献']::text[],
    '将在本地纳税或地方经济贡献作为取得财政支持的必要条件或唯一依据。',
    '财政奖励、补贴、返还等政策措施。',
    '需核实是否存在明确上位法依据及必要性证明。',
    ARRAY['资金性质', '适用对象是否开放', '竞争影响评估材料']::text[],
    '避免将本地纳税额作为唯一计算依据，采用客观绩效指标。',
    '公平竞争审查条例（演示关联，待人工核验）',
    'enabled'
  ),
  (
    'R003',
    '本地业绩加分审查规则',
    '商品和要素自由流动',
    '地域业绩限制',
    '较高',
    ARRAY['本地业绩', '属地业绩', '本地区项目']::text[],
    '在招标投标或政府采购中对本地业绩设置加分或门槛。',
    '招标投标、政府采购、特许经营等项目。',
    '法律、行政法规另有规定的，需核验具体条款。',
    ARRAY['评分标准', '是否排除外地经营者', '项目特殊要求依据']::text[],
    '取消属地业绩加分，统一采用与履约能力相关的客观标准。',
    '招标投标领域公平竞争审查规则（演示关联，待人工核验）',
    'enabled'
  ),
  (
    'R004',
    '选择性财政奖励审查规则',
    '影响生产经营成本',
    '差异化财政支持',
    '不确定',
    ARRAY['专项奖励', '一企一策', '财政补贴']::text[],
    '无正当依据对特定经营者给予差异化财政奖励或一对一优惠安排。',
    '专项奖励、产业扶持、招商优惠等政策。',
    '需结合必要性、替代方案、实施期限与证明材料综合判断。',
    ARRAY['制定依据', '公开程序', '适用条件是否平等开放']::text[],
    '将支持条件改为客观可核验标准，并向符合条件经营者平等开放。',
    '公平竞争审查条例（演示关联，待人工核验）',
    'needs_review'
  )
ON CONFLICT (rule_code) DO NOTHING;
