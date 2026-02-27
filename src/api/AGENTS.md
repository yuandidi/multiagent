# Module: api

## Purpose
HTTP API 层 — 路由、中间件、请求处理。将内部 Service 暴露为 REST API 和 SSE 流。

## Key Files
- `router.ts` — 轻量级 HTTP Router（基于原生 http 模块），支持 GET/POST/PUT/DELETE + 路径参数 + 中间件
- `container.ts` — DI 容器工厂：组装 model、memory、tools、gate、eventBus 等依赖
- `middleware.ts` — API Key 认证中间件
- `app.ts` — 应用组装入口：创建 Container + Router，注册所有路由

## handlers/ 子目录
- `agent.handler.ts` — 原始 Agent 对话 API（基于 Container 中的全局模型）
- `platform-chat.handler.ts` — 平台对话 API（基于 App 配置动态创建运行时）
- `app.handler.ts` — AgentApp CRUD
- `conversation.handler.ts` — 对话管理
- `user.handler.ts` — 用户注册/登录
- `workspace.handler.ts` — 工作空间管理
- `sse.handler.ts` — 全局 SSE 事件流
- `dag.handler.ts` — DAG 工作流执行
- `metrics.handler.ts` — 指标查询
- `tool.handler.ts` — 工具列表
- `health.handler.ts` — 健康检查
- `dashboard.handler.ts` — UI 静态文件

## Patterns
- **Factory 模式**：所有 handler 都是 `createXxxHandlers(deps?)` 工厂函数，返回方法对象
- Handler 职责：参数校验 → 调用 service → 格式化 HTTP 响应
- Handler 不含业务逻辑
- 路由注册统一在 `app.ts` 中完成

## Conventions
- 平台 API 路由跳过 API Key 中间件（`{ skipMiddleware: true }`）
- Runtime API 路由走 API Key 认证
- SSE 端点手动设置 `Content-Type: text/event-stream`
- 用 `json(res, data, status)` 工具函数统一响应格式

## Dependencies
- 依赖: `types`, `platform`, `execution`, `memory`, `model`, `tool`, `control`, `observability`, `event-bus`
- 被依赖: `src/index.ts`（入口）
