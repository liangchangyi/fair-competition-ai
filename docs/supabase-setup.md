# Supabase 最小连接检查说明

本文说明如何在 Supabase 中执行健康检查表 SQL，并在本项目中验证连接。

## 1. 进入 Supabase SQL Editor

1. 打开 [Supabase](https://supabase.com/) 并登录。
2. 进入你的项目。
3. 左侧菜单选择 **SQL Editor**（SQL 编辑器）。
4. 新建一条查询（New query）。

## 2. 打开本项目中的 SQL 文件

在本机打开项目文件：

`supabase/migrations/001_system_health.sql`

## 3. 复制全部 SQL

选中该文件中的**全部内容**并复制。不要修改其中的表名、策略名或测试数据。

## 4. 粘贴并运行

1. 将复制的 SQL 粘贴到 Supabase SQL Editor。
2. 点击 **Run**（运行）。
3. 确认执行成功（无报错）。

该脚本可重复执行：表、测试记录和只读策略已按幂等方式编写。

## 5. 回到本项目运行系统检查

1. 确保本地已配置 `.env.local`（仅含 Project URL 与 Publishable key，不要放入 Secret key）。
2. 启动开发服务器：`npm run dev`。
3. 浏览器打开 `/settings`。
4. 切换到 **系统状态**。
5. 点击 **运行系统检查**。

也可直接访问：

`GET /api/system/supabase-check`

## 6. 成功与失败分别会看到什么

### 成功

- 数据库状态显示为 **已连接**
- 检查时间显示为数据库记录中的 `updated_at`
- 提示类似：连接成功，健康状态：ok
- 不会显示 URL 或密钥

### 常见失败

- **缺少环境变量**：提示缺少 `NEXT_PUBLIC_SUPABASE_URL` 或 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- **测试表尚未创建**：提示 `Supabase已配置，但system_health测试表尚未创建`（请先在 SQL Editor 执行上述 migration）
- **其他连接/查询失败**：显示通用错误，不会暴露密钥或完整连接串

## 7. 安全提醒

- 不得上传、粘贴到聊天或分享 **Secret key / service role key**。
- 本检查仅使用 Publishable key（公开可发布密钥）。
- `.env.local` 不得提交到 Git。
- 健康检查表仅允许读取，浏览器端不能新增、修改或删除。

---

## 创建知识库核心表

在确认 `system_health` 已可用后，继续创建知识库三张核心表及演示种子数据。

**注意：执行前不要删除已有的 `system_health` 表。**

### 1. 打开本项目中的 SQL 文件

在本机打开：

`supabase/migrations/002_knowledge_core.sql`

### 2. 复制全部 SQL

选中该文件中的**全部内容**并复制。  
不要只复制文件路径；也不要粘贴 Secret key 或数据库密码。

### 3. 进入 Supabase 控制台

1. 登录 Supabase 并打开你的项目。
2. 左侧选择 **SQL Editor**。
3. 点击 **New query**（新建查询）。

### 4. 粘贴并运行

1. 将复制的 SQL 粘贴到编辑器。
2. 点击 **Run**。
3. 确认执行成功（无报错）。

该脚本可重复执行：表、函数、触发器、只读策略与种子数据均按幂等方式编写。

### 5. 在 Table Editor 中检查

1. 打开 **Table Editor**。
2. 确认出现以下三张表：
   - `documents`
   - `cases`
   - `review_rules`
3. 分别打开三张表，检查演示记录数量大致为：
   - `documents`：5 条
   - `cases`：3 条
   - `review_rules`：4 条
4. 在表设置中确认 **RLS（Row Level Security）已开启**。

### 6. 重要提醒

- `cases` 中当前记录为**界面演示数据**，`source_status` 为 `demo_unverified`，**尚未核验**，不能作为真实法律依据。
- 不得把 Secret key、service role key 或数据库密码放入项目代码、聊天或 Git。
- 本次只建立表结构与只读演示数据；`/knowledge` 现已从数据库只读加载。
- 不要修改或删除已执行的 `001_system_health.sql` 及其表。

---

## 配置邮箱密码登录

本项目使用 Supabase Auth 的邮箱密码登录/注册，确认邮件回调地址为 `/auth/confirm`。请勿在文档或聊天中填写真实邮箱、密码或密钥。

### 1. 启用 Email 登录

1. 打开 Supabase 控制台，进入你的项目。
2. 左侧进入 **Authentication**。
3. 打开 **Providers**（或 Sign In / Providers）。
4. 确认 **Email** 已启用。

### 2. 配置 Site URL 与 Redirect URLs

1. 仍在 **Authentication** 中，进入 **URL Configuration**。
2. 本地开发将 **Site URL** 设置为：

```text
http://localhost:3000
```

3. 在 **Redirect URLs** 中加入：

```text
http://localhost:3000/auth/confirm
```

### 3. 修改确认邮件模板

1. 进入 **Authentication → Email Templates**。
2. 打开 **Confirm signup** 模板。
3. 将确认链接设置为（务必使用 `token_hash`，不要使用已弃用的其它参数组合）：

```text
{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
```

4. 保存模板。

### 4. 开发阶段关闭邮箱确认（当前推荐）

若控制台暂时无法修改确认邮件模板，可在 **Authentication → Providers → Email** 中关闭 **Confirm email**。

此时注册流程为：

1. 打开 `/login`，切换到 **注册**。
2. 填写有效邮箱与至少 8 位密码并提交。
3. `signUp` 成功且返回 Session 时，应用会**直接跳转首页**，不再提示前往邮箱确认。
4. `/auth/confirm` 路由仍保留，但当前开发流程不依赖它。

### 5. 将来重新开启邮箱确认时

1. 重新启用 **Confirm email**，并按上文配置 Site URL、Redirect URLs 与 Confirm signup 模板。
2. 注册成功但**无 Session** 时，界面会提示「注册申请已提交，请前往邮箱完成确认」（这是预期成功态，不是程序错误）。
3. 用户点击邮件中的确认链接，经 `/auth/confirm` 完成验证后进入首页。
4. 若链接无效或过期，会进入 `/auth/error`，可返回登录页重试。

### 6. 如何登录、退出并测试受保护页面

1. **登录**：在 `/login` 使用已确认邮箱与密码登录，成功后进入首页 `/`。
2. **侧边栏**：登录后应显示当前用户邮箱与「退出登录」；未登录时显示「登录」。
3. **退出**：点击「退出登录」，应跳转到 `/login`。
4. **受保护页面**（未登录应跳转到 `/login`）：
   - `/chat`
   - `/review`
   - `/knowledge`
   - `/history`
   - `/settings`
5. **公开页面**（无需登录）：
   - `/`
   - `/login`
   - `/auth/confirm`
   - `/auth/error`
   - `/api/system/supabase-check`

### 7. 安全提醒

- 不得在文档、代码或聊天中写入真实邮箱密码、Access Token、Refresh Token 或 Secret key。
- 本应用仅使用 Publishable key；不得用 service role 绕过 RLS。
- 不要修改现有数据库 RLS 策略来“方便调试登录”。

---

## 创建审查记录表

用于保存登录用户的审查任务（`review_tasks`）与逐条风险分析结果（`review_results`）。本阶段**不保存完整政策原文**，也不插入演示任务数据。

**注意：执行前不要删除或修改** `system_health`、知识库三张表，以及已执行的 `001` / `002` migration。

### 1. 打开本项目中的 SQL 文件

在本机打开：

`supabase/migrations/003_review_records.sql`

### 2. 复制全部 SQL

选中该文件中的**全部内容**并复制。  
不要只复制文件路径；也不要粘贴 Secret key 或数据库密码。

### 3. 进入 Supabase 控制台

1. 登录 Supabase 并打开你的项目。
2. 左侧选择 **SQL Editor**。
3. 点击 **New query**（新建查询）。

### 4. 粘贴并运行

1. 将复制的 SQL 粘贴到编辑器。
2. 点击 **Run**。
3. 确认执行成功（无报错）。

该脚本可重复执行：函数、表、索引、触发器与 RLS 策略均按幂等方式编写。

### 5. 在 Table Editor 中检查

1. 打开 **Table Editor**。
2. 确认出现以下两张表：
   - `review_tasks`
   - `review_results`
3. 分别打开两张表，确认**初始记录数为 0**（正常：本 migration 不插入演示数据）。
4. 在表设置中确认 **RLS（Row Level Security）已开启**。

### 6. 后续如何产生数据

- 后续将由**已登录用户**通过应用创建审查任务与结果。
- 不要在 SQL Editor 中手工填写其他用户的 `auth.users` ID 来伪造演示数据。
- 不要使用 service role / Secret key 绕过 RLS。

### 7. 重要提醒

- `review_tasks` 本阶段不保存完整政策原文（有意的安全设计）。
- `task_code` 由数据库函数自动生成，格式为 `REV-YYYYMMDD-XXXXXXXX`。
- `anon` 角色不得读写这两张表；仅 `authenticated` 可操作自己的数据。

---

## 创建文档切片与向量表

用于保存法律规范正文切片（`document_chunks`），并启用 pgvector 与基础相似度检索函数。本阶段**不生成 Embedding、不插入演示切片、不固定向量维度、不创建向量索引**。

**注意：执行前不要删除或修改** 已执行的 `001` / `002` / `003` migration 及其表。

### 1. 打开本项目中的 SQL 文件

在本机打开：

`supabase/migrations/004_document_chunks.sql`

### 2. 复制全部 SQL

选中该文件中的**全部内容**并复制。  
不要只复制文件路径；也不要粘贴 Secret key 或数据库密码。

### 3. 进入 Supabase 控制台

1. 登录 Supabase 并打开你的项目。
2. 左侧选择 **SQL Editor**。
3. 点击 **New query**（新建查询）。

### 4. 粘贴并运行

1. 将复制的 SQL 粘贴到编辑器。
2. 点击 **Run**。
3. 确认执行成功（无报错）。

该脚本可重复执行：扩展、表、索引、触发器、RLS 策略与函数均按幂等方式编写。

### 5. 检查扩展

1. 打开 **Database → Extensions**（或等价入口）。
2. 确认 **vector** 已启用。
3. （可选）确认 **pgcrypto** 已启用。

### 6. 在 Table Editor 中检查

1. 打开 **Table Editor**。
2. 确认出现表：`document_chunks`。
3. 打开该表，确认**初始记录数为 0**（正常：本 migration 不插入演示数据）。
4. 确认 **RLS（Row Level Security）已开启**。
5. 当前策略：仅 `authenticated` 可读取；浏览器端不可 insert / update / delete。

### 7. 检查检索函数

1. 打开 **Database → Functions**（或 SQL Editor 查询函数列表）。
2. 确认已创建：`match_document_chunks`。
3. 当前没有任何 Embedding 数据时，调用该函数返回空结果是正常的。

### 8. 当前刻意未完成的事项

- 尚未选定 Embedding 模型，因此 `embedding` 列**未固定维度**（未写 `vector(1536)` 等）。
- 尚未创建 HNSW / IVFFlat 等向量索引。
- 尚未导入正式法律正文，也未计算真实 `content_hash`。
- 不要在 SQL Editor 中手工填写伪造法律正文或随机向量。

### 9. 后续步骤（本次不要做）

选定 Embedding 模型后，再通过**单独 migration** 固定维度、创建向量索引，并实现切分与向量写入流程。

---

## 配置知识库管理员和导入权限

用于授予 `knowledge_admin`，并将人工核验后的切片写入 `document_chunks`。本阶段**不生成 Embedding、不上传原始文件**。

### 1. 执行 migration

1. 打开并复制全部内容：`supabase/migrations/005_admin_chunk_import.sql`
2. 进入 Supabase **SQL Editor** → New query → 粘贴 → **Run**
3. 确认执行成功

该脚本会创建：

- 表 `user_roles`
- 函数 `is_knowledge_admin()`
- `document_chunks` 的管理员 INSERT 策略（仍不开放 UPDATE/DELETE）

### 2. 手工授予管理员角色

1. 进入 **Authentication → Users**
2. 找到自己的用户，复制用户 UUID
3. 回到 **SQL Editor**，执行（把 UUID 换成你自己的，不要提交到 Git）：

```sql
insert into public.user_roles (user_id, role)
values ('替换为自己的用户UUID', 'knowledge_admin')
on conflict (user_id, role) do nothing;
```

### 3. 验证导入权限

1. 登录应用，打开 `/knowledge/import`
2. 刷新页面
3. 完成解析且无错误时，「确认导入数据库」应对管理员启用
4. 非管理员账号应看到：当前账号没有知识库导入权限

### 4. 导入后检查

1. 在 Table Editor 打开 `document_chunks`
2. 确认新增切片
3. 确认 `embedding_status = pending`
4. 确认 `embedding` 为空
5. 确认 Supabase Storage 中没有原始 Markdown/TXT 文件

### 5. 安全提醒

- 不要把用户 UUID 写入 Git 仓库或聊天记录
- 不要给不受信任用户授予 `knowledge_admin`
- 不要使用 service role / Secret key 绕过 RLS
- 管理员角色必须由项目所有者在 SQL Editor 手工授予，前端不得自助提权
