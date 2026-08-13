# 政策措施初步审查执行说明

本项目已实现基于粘贴文本的单次政策措施初步审查。结果仅供识别风险条款和事实缺口，不代替正式审查程序或法律意见。

## 1. 审查链路

```text
用户粘贴政策文本
→ 创建 processing 审查任务
→ 最多 4 路语义检索
→ 合并最多 10 条规范来源
→ DeepSeek 生成结构化 JSON
→ 服务端校验引用与政策摘录
→ 原子写入 review_result_payloads 并更新任务为 completed
→ /review 展示结果；/history 可回看
```

## 2. 数据保存边界

- 政策文本只在本次请求内存中处理
- 数据库仅保存：SHA-256、字符数、结构化结果、引用来源摘要
- **不保存**完整政策原文、Embedding、system prompt、完整模型原始响应

## 3. 检索策略

- 查询一：全国性核心审查查询
- 查询二至四：政策风险片段查询（确定性规则，不调用模型改写）
- 任一路失败不影响其他成功分支
- 全国性规范优先排序

## 4. 结果校验

- JSON 结构运行时校验
- 引用编号必须属于 S1—S10
- 政策摘录必须能在规范化政策文本中匹配
- 引用修复最多 1 次

## 5. 数据库

需在 Supabase SQL Editor 手工执行：

`supabase/migrations/009_review_execution.sql`

该 migration 会：

- 扩展 `review_tasks` 字段
- 创建 `review_result_payloads`（一任务一条结果，`task_id` 唯一）
- 创建 `complete_review_task` / `fail_review_task`（`SECURITY INVOKER`）

## 6. 当前范围

- 已完成：粘贴文本审查、结果保存、历史回看
- 未完成：文件上传、OCR、PDF/Word、多轮追问、流式输出、联网检索

## 7. 测试建议

1. 登录后打开 `/review`
2. 填入财政奖励类政策并点击「开始初步审查」
3. 检查风险事项、引用定位与来源卡片
4. 打开 `/history` 查看刚完成的任务
5. 再次审查应创建新任务，不覆盖旧结果
