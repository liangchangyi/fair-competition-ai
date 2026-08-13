# 政策文件元数据故障排查

上传流程阶段：

```text
validate → register_metadata → upload_storage → mark_uploaded → read_metadata → complete
```

常见错误代码：

| 代码 | 含义 |
| --- | --- |
| `FILE_REGISTER_FAILED` | 元数据登记失败 |
| `FILE_UPLOAD_FAILED` | Storage 上传失败 |
| `FILE_METADATA_UPDATE_FAILED` | 文件已上传，但状态更新失败 |
| `FILE_METADATA_READ_FAILED` | 状态已更新，但安全元数据读取/映射失败 |
| `FILE_ROLLBACK_FAILED` | 状态更新失败且清理 Storage 对象也失败 |

不要把“读取失败”与“更新失败”混用。

## 手工检查 SQL（Supabase SQL Editor）

### 检查函数是否存在

```sql
select
  n.nspname as schema_name,
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'register_policy_file',
    'mark_policy_file_uploaded',
    'mark_policy_file_failed'
  )
order by p.proname;
```

期望参数签名：

* `register_policy_file(p_original_filename text, p_mime_type text, p_file_extension text, p_size_bytes bigint, p_sha256 text, p_review_task_id uuid)`
* `mark_policy_file_uploaded(p_file_id uuid)`
* `mark_policy_file_failed(p_file_id uuid, p_safe_error_code text)`

### 检查 policy_files 表

```sql
select
  table_schema,
  table_name
from information_schema.tables
where table_schema = 'public'
  and table_name = 'policy_files';
```

### 检查 RLS 是否开启

```sql
select
  schemaname,
  tablename,
  rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename = 'policy_files';
```

`rowsecurity` 应为 `true`。

### 检查 SELECT 策略是否存在

```sql
select
  policyname,
  cmd,
  roles
from pg_policies
where schemaname = 'public'
  and tablename = 'policy_files'
order by policyname;
```

应包含对 `authenticated` 的 `SELECT` 策略，条件为当前用户且未软删除。

## Migration 提醒

若仍出现元数据读取/更新问题，请在 SQL Editor 执行：

```text
supabase/migrations/011_fix_policy_file_metadata.sql
```

该 migration 将 `mark_policy_file_uploaded` 改为更新后直接返回安全元数据字段，避免额外查询。

不要在排查 SQL 中查询或展示文件正文、对象路径或真实用户 ID。
