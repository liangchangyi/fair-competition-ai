# DeepSeek 模型连接配置

本项目已实现 DeepSeek 生成模型的服务器端连接检查，当前仅用于系统健康检查，尚未接入知识问答或法律结论生成。

## 1. 创建 API Key

1. 登录 [DeepSeek 开放平台](https://platform.deepseek.com/)。
2. 在控制台创建 API Key。
3. 妥善保存 Key，不要写入 Git、文档或聊天记录。

## 2. 配置本地环境变量

在 `.env.local` 中配置以下服务器端变量：

```env
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
```

- API Key 只能保存在 `.env.local`，不得使用 `NEXT_PUBLIC_` 前缀。
- 当前允许 `deepseek-v4-flash` 与 `deepseek-v4-pro`。
- 不要使用已停止支持的 `deepseek-chat` 或 `deepseek-reasoner`。

## 3. 重启并检查连接

1. 重启本地开发服务。
2. 登录后打开 `/settings`。
3. 在“系统状态”点击“运行系统检查”。
4. 成功时，模型 API 显示“已连接”，并仅显示服务商、模型和最后检查时间。

## 4. 当前范围

- 已完成：服务器端 DeepSeek 配置、OpenAI 兼容客户端、单次文本生成函数、模型连接检查接口、系统状态页独立检查。
- 未完成：将语义检索结果发送给 DeepSeek、RAG 法律回答、多轮聊天、流式输出、自动政策审查、JSON 法律结论。

## 5. 安全说明

- Key 仅在 Next.js 服务器端 API 路由和 `server-only` 模块中使用。
- 浏览器不会收到 API Key、Base URL、Authorization Header 或测试提示词。
- 连接检查不会保存输入提示词或模型输出正文。
