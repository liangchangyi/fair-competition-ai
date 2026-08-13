# 阿里云百炼 Embedding 配置

本项目已实现 Embedding 服务连接检查与管理员手动触发的文档切片向量生成。

## 1. 配置本地环境变量

在 `.env.local` 中配置以下服务器端变量：

```env
DASHSCOPE_API_KEY=
DASHSCOPE_BASE_URL=
EMBEDDING_MODEL=text-embedding-v4
EMBEDDING_DIMENSIONS=1024
```

- API Key 只能保存在 `.env.local`，不得使用 `NEXT_PUBLIC_` 前缀。
- 不要将真实 API Key、Base URL 或 Workspace 信息写入 Git、文档或聊天记录。

## 2. 执行数据库迁移

在 Supabase SQL Editor 中依次执行：

1. `supabase/migrations/006_embedding_1024.sql`
2. `supabase/migrations/007_embedding_generation.sql`

`006` 会将 `document_chunks.embedding` 固定为 `vector(1024)`，重建
`match_document_chunks`，并创建部分 HNSW 余弦索引。

`007` 会新增向量生成状态字段，以及领取、完成、失败三个 RPC 函数。
它不会生成、更新或覆盖任何向量。

## 3. 重启并检查连接

1. 重启本地开发服务。
2. 登录后打开 `/settings`。
3. 在“系统状态”点击“运行系统检查”。
4. 成功时，Embedding 服务显示“已连接”，并仅显示服务商、模型、维度和检查时间。

## 4. 生成文档切片向量

1. 在 Supabase SQL Editor 执行 `supabase/migrations/007_embedding_generation.sql`。
2. 登录知识库管理员账号后打开 `/knowledge/embeddings`。
3. 查看 pending、processing、completed、failed 数量。
4. 点击“生成全部待处理向量”。
5. 系统会连续调用批处理接口，每批最多处理 10 条切片。
6. `completed` 记录应拥有 1024 维向量，`embedding_model = text-embedding-v4`，
   `embedding_dimensions = 1024`。
7. `failed` 记录只保存安全错误代码，不保存供应商完整错误正文。
8. 可点击“重试失败切片”，每批最多 10 条，且仅重试 `attempt_count < 3` 的记录。
9. 不得在浏览器显示完整向量。
10. 本阶段尚未接入 DeepSeek 和知识问答。

## 5. 当前范围

- 已完成：服务器端连接测试、单文本与批量向量生成、1024 维数据库约束、HNSW 索引、
  管理员手动批处理向量生成页面。
- 未完成：向量检索页面、知识问答接口、自动定时任务、DeepSeek 接入。
