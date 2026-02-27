# Module: platform

## Purpose
多租户平台层 — 用户、工作空间、Agent App、对话的持久化管理。将单体 Agent Runtime 升级为 Dify/Coze 式的平台基座。

## Key Files
- `db.ts` — Prisma Client 单例
- `user.service.ts` — 用户注册/查询
- `workspace.service.ts` — 工作空间 CRUD + 成员管理
- `app.service.ts` — AgentApp CRUD（创建/更新/发布/归档）
- `conversation.service.ts` — 对话和消息的持久化
- `app-runtime.ts` — 工厂函数：将数据库中的 AgentApp 配置转化为可执行的 AgentExecutor

## Patterns
- **Plain object 模式**：所有 service 是 `const xxxService = { ... }` 形式，因为它们只是数据库 CRUD 的薄封装，无内部状态
- **Factory 模式**：`app-runtime.ts` 的 `createAppRuntime()` 是无状态工厂
- 新增 service 时，创建 `<domain>.service.ts`，在 `index.ts` 中 re-export

## Conventions
- Service 方法返回 Prisma 实体，不做额外转换
- Service 不依赖 HTTP 概念（无 req/res），保持可测试
- JSON 字段（如 enabledTools、workflowGraph）在 service 层做 JSON.stringify/parse
- `app-runtime.ts` 中的 `BUILTIN_TOOLS` Map 是所有内置工具的注册表

## Dependencies
- 依赖: `types`, Prisma Client (`@prisma/client`)
- 被依赖: `api/handlers`(user/workspace/app/conversation/platform-chat), `memory`(persistent.store)
