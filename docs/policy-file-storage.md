# 政策文件私有存储

本系统使用 **Supabase Storage** 的私有 Bucket 保存政策审查相关原件，Postgres 仅保存元数据。

## 基本约定

1. Bucket 名称为 `policy-files`，`public = false`（私有）。
2. 用户只能访问自己目录下的对象；对象路径第一段为当前登录用户 UUID。
3. 路径格式：`{user_id}/{yyyy}/{mm}/{file_id}/{stored_filename}`。
4. 单文件最大 **20 MB**。
5. 允许类型：PDF、DOC、DOCX、TXT、Markdown。
6. 下载通过 **短时效签名 URL**（默认 60 秒），不提供长期公开 URL。
7. Postgres 的 `policy_files` 表只保存元数据，**不保存文件正文**。
8. 当前阶段**不解析**文件正文，不执行 OCR。
9. 上传后仍需在审查页**粘贴政策文本**才能开始初步审查；上传不会自动触发审查。
10. 删除通过 Storage API 删除对象，并对元数据做软删除；不直接改写 `storage.objects` 行。
11. 全程使用当前用户会话，**不使用 service role key**。

## 安全要点

- 客户端不得自定义 `object_path` / `user_id` / Bucket。
- 上传 `upsert: false`，禁止覆盖已有路径。
- 扩展名与浏览器 MIME 仅作辅助校验，服务器会校验文件头（Magic Bytes）。
- 页面不展示 Storage 路径、Bucket 内部配置、SHA-256 完整值、用户 ID 或签名 URL（下载响应短暂返回签名 URL，页面不持久展示）。

## 手工执行 Migration

请在 Supabase SQL Editor 执行：

```text
supabase/migrations/010_policy_files_storage.sql
```

本仓库不会自动在远程执行该 migration。执行后，在设置页运行系统检查，确认「文件存储：已连接」。
