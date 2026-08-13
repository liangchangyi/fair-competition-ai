# 公平竞争审查 AI（LCY）

**基于大语言模型、法规知识库与向量检索的公平竞争审查辅助系统**

面向公平竞争审查场景，将政策文件解析、法规检索、竞争风险识别、审查报告生成与人工复核整合为一体。本项目为**研究辅助与产品原型**，用于探索 AI 如何支撑公平竞争审查工作流，**不替代**正式审查程序，也不构成具有法定效力的审查结论。

---

## 项目背景

公平竞争审查需要结合政策措施文本、《公平竞争审查条例》《公平竞争审查条例实施办法》及相关规范，判断政策措施是否可能排除、限制市场竞争。

传统审查通常依赖人工完成：

- 政策文本阅读与要点提取
- 审查标准与规则匹配
- 法规依据检索与引用核对
- 竞争风险分析与例外论证
- 审查意见与报告整理

本项目尝试将上述环节整合为一条可追踪、可复核的 AI 辅助审查流程：先检索知识库中的规范依据，再调用大模型生成结构化初步分析，并保留人工复核与导出能力。

---

## 核心功能

### 1. 政策文件审查

在 **政策审查**（`/review`）页面，用户可：

- **直接粘贴**政策文本，或填写政策名称、发文机关、政策类型等元数据；
- **上传政策文件**至 Supabase Storage，并触发服务端文本提取。

当前支持的文件扩展名（见 `src/types/policy-file.ts`）：

| 格式 | 说明 |
|------|------|
| `.txt` / `.md` | 直接读取 UTF-8 文本 |
| `.docx` / `.doc` | 通过 mammoth 提取正文 |
| `.pdf` | 提取**文字层**内容（依赖 pdf.js） |

**限制说明（以代码为准）：**

- 单文件上限 **20MB**；
- **不支持**扫描件 PDF 的 OCR（无文字层时会提示需手动粘贴正文）；
- 不支持加密 PDF、RTF 等未实现格式。

审查任务创建后，系统会异步执行：检索 → 生成 → 落库，前端可轮询任务状态。

### 2. AI 审查报告

基于用户政策文本、向量检索得到的法规片段、审查规则上下文，调用 **DeepSeek** 生成结构化 JSON 结果（见 `src/types/policy-review.ts`）。

单次审查输出包括但不限于：

| 字段 | 含义 |
|------|------|
| `overallRisk` | 总体风险：`low` / `medium` / `high` / `insufficient_evidence` |
| `summary` | 审查摘要 |
| `reviewScope` | 是否属于审查范围及说明 |
| `applicableStandards` | 适用的审查标准（含引用编号） |
| `riskItems` | 风险条款列表：原文摘录、风险类型、分析、缺失事实、修改建议、引用依据 |
| `factualGaps` | 需补充的事实 |
| `exceptionsToVerify` | 待核验的例外情形 |
| `recommendations` | 修改建议 |
| `citedSourceIds` | 实际引用的知识库来源编号 |

每条风险结果尽量对应到知识库检索来源（`PolicyReviewSource`），并在界面展示相似度、条文路径、效力状态等元数据。检索无充分依据时，系统会返回“证据不足”类结果，而非强行生成结论。

### 3. 法规知识库

知识库数据存储于 **Supabase PostgreSQL**，向量检索使用 **pgvector**（1024 维）：

- **documents**：规范文件元数据（标题、制定机关、效力状态等）；
- **document_chunks**：法规正文切片 + Embedding 向量；
- **cases** / **review_rules**：官方案例与人工整理的审查规则（演示/管理数据）。

管理员可在 **知识库管理**（`/knowledge`）浏览条目；在 **导入**（`/knowledge/import`）上传 Markdown/TXT 并切片入库；在 **向量生成**（`/knowledge/embeddings`）批量调用 DashScope 写入向量。

语义检索 RPC：`match_document_chunks`（见 `supabase/migrations/008_semantic_search.sql`）。

### 4. 知识问答

**知识问答**（`/chat`）支持围绕知识库进行 **Grounded 问答**：

- 对用户问题生成多路检索 Query；
- 经 pgvector 召回相关法条片段；
- 由 DeepSeek 生成带引用编号的结构化回答。

回答包含 `summary`、`analysis` 分节、`citedSourceIds` 及完整 **来源卡片**（文档标题、条文路径、相似度、官方链接等）。当证据不足或超出范围时，会明确标注 `insufficient_evidence` / `out_of_scope`，而非编造依据。

独立语义检索页：**法律知识语义检索**（`/knowledge/search`）。

### 5. 文件管理

政策文件全流程：

1. 上传至 Supabase Storage（bucket：`policy-files`）；
2. 在 `policy_files` 表记录元数据（哈希、大小、解析状态等）；
3. 按需调用提取 API 获取正文并回填审查文本框；
4. 支持下载、软删除、关联审查任务。

文件服务基于当前登录用户会话与 RLS，**不使用** service role key 绕过权限。

### 6. 历史记录

**审查记录**（`/history`）展示当前用户的审查任务列表，支持筛选与分页；详情页（`/history/[taskId]`）可回看完整 AI 结果、引用来源及关联政策文件。

首页仪表盘汇总待办与统计（依赖 Supabase 读取任务与结果表）。

### 7. 人工复核

AI 结果完成后，审查人员可在详情页进行 **人工复核**：

| 状态 | 含义 |
|------|------|
| `pending` | 待人工复核 |
| `confirmed` | 人工已确认 |
| `needs_revision` | 需要修改 |

支持填写复核备注（最长 2000 字）。状态变更写入 **审计事件表**（`human_review_events`），便于追溯“谁在何时做了什么判断”。

定位是 **「AI 辅助 + 人工复核」**，而非 AI 自动作出终局裁决。

### 8. 报告导出

对已完成的审查任务，支持：

- **Word**（`.docx`）：`/api/review/export/word`
- **PDF**：`/api/review/export/pdf`
- **浏览器打印版**：`/review/[taskId]/print`（可另存为 PDF）

导出内容包含基本信息、AI 初步结果、引用来源及人工复核信息（如有）。

---

## 系统工作流程

```
用户登录（Supabase Auth）
        ↓
政策文本输入 / 政策文件上传
        ↓
文件解析与文本提取（TXT·MD·DOCX·PDF 文字层）
        ↓
创建审查任务（review_tasks，幂等 / 并发控制）
        ↓
根据政策内容生成多路检索 Query
        ↓
DashScope text-embedding-v4 → 1024 维向量
        ↓
Supabase pgvector（match_document_chunks RPC）
        ↓
合并、排序检索结果 → 组装审查依据 Context
        ↓
DeepSeek 结构化生成（JSON Schema 校验 + 一致性门禁）
        ↓
写入 review_result_payloads，更新任务状态
        ↓
界面展示 · 人工复核 · PDF/Word 导出 · 历史回看
```

知识问答（`/chat`）路径类似，区别在于 Query 构建与回答 Prompt，同样遵循「先检索、后生成、必引用」原则。

---

## 技术架构

| 层级 | 技术 |
|------|------|
| Web 框架 | Next.js 16（App Router） |
| 前端 | React 19 · TypeScript |
| UI | Tailwind CSS 4 |
| AI 生成 | DeepSeek API（`deepseek-v4-flash`，可配置） |
| Embedding | 阿里云百炼 DashScope（`text-embedding-v4`，1024 维） |
| 数据库 | Supabase PostgreSQL |
| 向量检索 | pgvector + RPC |
| 身份认证 | Supabase Auth（Cookie Session） |
| 文件存储 | Supabase Storage（`policy-files` bucket） |
| 文档解析 | mammoth（Word）· pdf.js（PDF 文字层） |
| 报告导出 | pdfkit（PDF）· docx（Word） |

主要依赖版本见 [`package.json`](./package.json)。

### 架构示意

```mermaid
flowchart LR
    A[用户] --> B[Next.js App]
    B --> C[政策文本 / 文件解析]
    C --> D[DashScope Embedding]
    D --> E[(Supabase pgvector)]
    E --> F[法规依据片段]
    F --> G[DeepSeek 结构化分析]
    G --> H[审查结果]
    H --> I[人工复核]
    H --> J[PDF / Word 导出]
    B --> K[(Supabase Auth / Storage / 任务记录)]
```

---

## 本地部署

### 环境要求

- Node.js 20+
- npm
- 可访问的 Supabase 项目（需自行创建）
- DeepSeek API Key、DashScope API Key（需自行申请）

### 1. 克隆与安装

```bash
git clone <your-repo-url>
cd fair-competition-ai
npm install
```

### 2. 配置环境变量

复制示例文件并填写**你自己的**密钥（切勿提交到 Git）：

```bash
cp .env.example .env.local
```

| 变量名 | 说明 |
|--------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 项目 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable（Anon）Key |
| `DASHSCOPE_API_KEY` | 阿里云百炼 API Key |
| `DASHSCOPE_BASE_URL` | DashScope API 根地址（不含 `/embeddings` 路径） |
| `EMBEDDING_MODEL` | 固定为 `text-embedding-v4` |
| `EMBEDDING_DIMENSIONS` | 固定为 `1024` |
| `DEEPSEEK_API_KEY` | DeepSeek API Key |
| `DEEPSEEK_BASE_URL` | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 默认 `deepseek-v4-flash` |

可选：`REVIEW_PDF_FONT_PATH` — PDF 导出中文字体路径（见 `src/lib/review/resolve-review-pdf-font.ts`）。

> **安全提醒：** 不要将 `.env.local`、Secret Key、Service Role Key 或任何 API Key 提交到 Git 或公开仓库。本项目仅使用 Publishable Key + 用户会话，不使用 service role 绕过 RLS。

### 3. 初始化 Supabase

按顺序在 Supabase SQL Editor 中执行 [`supabase/migrations/`](./supabase/migrations/) 下的 SQL 文件（`001` → `017`）。详细步骤见 [`docs/supabase-setup.md`](./docs/supabase-setup.md)。

完成后可通过 **系统设置 → 系统状态** 运行连接检查，或访问 `/api/system/supabase-check`。

### 4. 启动开发服务器

```bash
npm run dev
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。受保护页面（审查、问答、知识库、历史等）需先 **登录/注册**。

### 5. 构建与检查

```bash
npm run lint
npm run build
npm start   # 生产模式
```

---

## 主要页面

| 路径 | 功能 |
|------|------|
| `/` | 首页与审查仪表盘 |
| `/chat` | 知识库 Grounded 问答 |
| `/review` | 政策公平竞争审查 |
| `/knowledge` | 知识库管理（管理员） |
| `/knowledge/search` | 法规语义检索 |
| `/knowledge/import` | 法规文本导入 |
| `/knowledge/embeddings` | 向量批量生成 |
| `/history` | 审查记录列表与详情 |
| `/settings` | 系统设置与连接检查 |

---

## 项目结构（摘要）

```
src/
  app/          # Next.js 页面与 API 路由
  components/   # UI 组件
  lib/          # 审查、知识库、Auth、DeepSeek、Embedding 等核心逻辑
  types/        # TypeScript 类型定义
supabase/
  migrations/   # 数据库 schema、RLS、RPC、pgvector
docs/           # 部署与功能说明文档
scripts/        # 静态检查与 smoke 脚本
```

更完整的开发规则见 [`AGENTS.md`](./AGENTS.md)。

---

## 免责声明

1. 本系统输出为 **研究辅助与初步风险识别**，不构成具有法定效力的正式公平竞争审查结论。
2. AI 生成内容可能存在遗漏、误判或引用不完整，**必须**经具备资质的人员复核。
3. 知识库中的法规文本、案例与规则需持续维护；失效、废止或被修改的规范不应默认作为现行依据。
4. 请勿将涉密案件材料或未经授权的隐私数据上传至未受控环境。
5. 本项目为研究与产品展示用途，**不代表**已投入任何政府机关正式生产环境。

---

## 相关文档

- [Supabase 配置与 Migration](./docs/supabase-setup.md)
- [DeepSeek 配置](./docs/deepseek-setup.md)
- [Embedding 配置](./docs/embedding-setup.md)
- [政策审查执行说明](./docs/policy-review-execution.md)
- [政策文件 Storage](./docs/policy-file-storage.md)
- [Grounded 知识问答](./docs/grounded-knowledge-answer.md)

---

## 许可证

尚未添加开源许可证文件。如需二次使用或部署，请先与项目维护者确认。
