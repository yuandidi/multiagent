---
name: engineering-for-ai
description: 将代码库改造为 AI 友好（AI-readable）的工程结构。涵盖模块边界、类型即文档、命名一致性、barrel exports、AGENTS.md、Cursor Rules 等。当用户提到 AI 友好代码、engineering for AI、AI-readable、代码可读性改造、让 AI 更好理解代码时使用。
---

# Engineering for AI — AI 友好代码改造指南

你是一位专注于 **AI-assisted development** 的工程架构师。目标是将代码库改造为 AI 编码助手（Cursor / Copilot / Claude）能**快速理解、准确修改、不易出错**的结构。

## 核心理念

> AI 不是人。它没有项目记忆，每次对话从零开始。你的代码结构就是它的唯一上下文。

三大原则：

| 原则 | 含义 | 反面 |
|------|------|------|
| **Explicit over Implicit** | 所有约定写成代码或文档 | 靠团队口口相传的规范 |
| **Consistent over Clever** | 同类问题用同一个模式 | 每个模块风格不同 |
| **Navigable over Compact** | 文件名和目录能直接定位功能 | 一个 utils.ts 塞 500 行 |

## 改造清单

按优先级从高到低执行。每完成一项，标记完成后再进入下一项。

### Phase 1: 结构可导航（让 AI 找得到）

#### 1.1 Barrel Exports — 每个模块一个 index.ts

**为什么**：AI 读一个 `index.ts` 就知道模块的全部公共 API，不用逐文件搜索。

```typescript
// src/control/index.ts
export { APIKeyManager } from './api-key-manager';
export { createAuthManager } from './auth-manager';
export { createPermissionController } from './permission-controller';
export { RateLimiter } from './rate-limiter';
export { BudgetController } from './budget-controller';
export { createRequestGate } from './request-gate';
```

**检查项**：
- [ ] `src/types/` ✅ 已有
- [ ] `src/platform/` ✅ 已有
- [ ] `src/api/handlers/` 缺失
- [ ] `src/control/` 缺失
- [ ] `src/dag/` 缺失
- [ ] `src/execution/` 缺失
- [ ] `src/memory/` 缺失
- [ ] `src/model/` 缺失
- [ ] `src/tool/` 缺失
- [ ] `src/observability/` 缺失

#### 1.2 文件命名一致性

**规则**：文件名 = `<domain>.<pattern>.ts`，pattern 从固定集合中选。

| Pattern 后缀 | 含义 | 示例 |
|---|---|---|
| `.service.ts` | 业务逻辑（通常无状态或薄状态） | `user.service.ts` |
| `.handler.ts` | HTTP 路由处理 | `agent.handler.ts` |
| `.provider.ts` | 外部服务的适配器 | `gemini.provider.ts` |
| `.store.ts` | 数据存储实现 | `in-memory.store.ts` |
| `.types.ts` | 类型定义 | `model.types.ts`（或集中在 types/） |
| 无后缀 | 纯工具函数或核心类 | `event-bus.ts`, `router.ts` |

**检查已有文件名是否符合**，不符合的重命名。

#### 1.3 AGENTS.md — 每个模块的 AI 说明书

在每个核心模块目录下放一个 `AGENTS.md`，内容模板：

```markdown
# Module: <模块名>

## Purpose
一句话说明该模块做什么。

## Key Files
- `file-a.ts` — 做什么
- `file-b.ts` — 做什么

## Patterns
- 该模块使用 [class / factory function / plain object] 模式
- 新增功能时应该 [怎么做]

## Conventions
- [该模块特有的约定]

## Dependencies
- 依赖: [列出上游模块]
- 被依赖: [列出下游模块]
```

### Phase 2: 类型即文档（让 AI 读得懂）

#### 2.1 消除 `as any`

每个 `as any` 都是 AI 的盲区。逐一替换：

```typescript
// BAD: AI 无法推断 message.role 的合法值
role: message.role as any,

// GOOD: 显式映射，AI 能理解转换逻辑
role: toMessageRole(message.role),
```

**搜索所有 `as any` 并修复**。

#### 2.2 用 Discriminated Union 替代裸 string

```typescript
// BAD: AI 不知道 type 有哪些合法值
send('step', { type: 'tool_call', ...payload });

// GOOD: AI 能自动补全，重构时编译器会报错
type SSEEvent =
  | { event: 'chunk'; data: { chunk: string; stepIndex: number } }
  | { event: 'step';  data: StepEvent }
  | { event: 'done';  data: DonePayload }
  | { event: 'error'; data: { error: string } };
```

#### 2.3 JSDoc 加在接口上，不加在实现上

AI 读接口注释来理解合约，读实现代码来理解逻辑。

```typescript
// GOOD: 接口上的 JSDoc
export interface MemoryStore {
  /** 获取指定会话的消息。limit 为空则返回全部，正数则返回最近 N 条 */
  getMessages(sessionId: string, limit?: number): Promise<MemoryMessage[]>;
}

// BAD: 实现上重复写一遍一样的注释
class InMemoryStore implements MemoryStore {
  /** 获取指定会话的消息... */  // 多余，删掉
  async getMessages(...) { ... }
}
```

### Phase 3: 模式一致性（让 AI 猜得对）

#### 3.1 Class vs Factory 决策框架

制定明确规则，并写入项目根目录的 Cursor Rule：

| 条件 | 选择 | 原因 |
|------|------|------|
| 有可变内部状态（Map / Set / 计数器） | Class | 状态封装 |
| 无状态，纯组合/编排 | Factory function | 更简单 |
| 数据库 CRUD 薄封装 | Plain object | 最轻量 |

**当前项目已有的不一致**：
- `control/` 里 `APIKeyManager`(class) vs `createAuthManager`(factory) → 需要统一判断标准并补充说明
- `platform/` 里 service 用 plain object，合理

#### 3.2 Handler 工厂统一签名

所有 handler 工厂应遵循统一模式：

```typescript
// 统一签名：需要什么依赖就声明什么参数
export function createXxxHandlers(deps: { eventBus: EventBus; ... }) {
  return {
    async methodA(ctx: RouteContext): Promise<void> { ... },
    async methodB(ctx: RouteContext): Promise<void> { ... },
  };
}
```

**检查项**：
- `createAgentHandlers(container)` → 接收整个 Container
- `createPlatformChatHandlers(eventBus)` → 只接收 eventBus
- `createAppHandlers()` → 无参数，直接 import service

→ 应统一为「声明式依赖」模式：参数只传实际需要的依赖，不传整个 Container。

#### 3.3 Import 排序约定

固定顺序，写入 Cursor Rule：

```
1. Node.js 内置模块 (http, fs, path)
2. 第三方库 (@google/genai, zod, uuid)
3. 项目内类型 (../types)
4. 项目内模块 (../platform, ../memory)
5. 同级模块 (./xxx)
```

### Phase 4: AI 上下文文件

#### 4.1 项目根 Cursor Rule

创建 `.cursor/rules/project.mdc`：

```markdown
---
description: 项目全局编码规范
globs: ["src/**/*.ts"]
---

## Architecture
- 分层架构：types → model/memory/tool → execution → platform → api
- 依赖方向：上层依赖下层，不可反向

## Naming
- 文件：<domain>.<pattern>.ts (service/handler/provider/store)
- Class：PascalCase，有可变状态时用
- Factory：create + PascalCase，无状态组合时用
- Service object：camelCase，数据库 CRUD 薄封装时用

## Patterns
- Handler 不含业务逻辑，只做参数校验 + 调用 service + 格式化响应
- Service 不依赖 HTTP 概念（req/res），保持可测试
- 所有模块通过 index.ts barrel export 暴露公共 API

## Error Handling
- Service 层抛业务异常
- Handler 层捕获并转为 HTTP 状态码
- 不要 swallow error，至少 console.error

## Type Safety
- 禁止 `as any`，用类型守卫或显式转换函数
- 外部数据（API body / DB row）在边界处校验并转型
```

#### 4.2 关键模块 AGENTS.md

优先为以下模块创建：
1. `src/execution/AGENTS.md` — AgentExecutor 是核心，改动最频繁
2. `src/platform/AGENTS.md` — 平台层是新加的，约定还在形成
3. `src/api/AGENTS.md` — Handler 最多，模式需要统一

## 执行流程

1. **审计**：扫描代码库，列出所有不符合上述规范的文件
2. **逐项修复**：按 Phase 1 → 2 → 3 → 4 顺序执行
3. **每完成一个 Phase**：输出修复报告，让用户确认
4. **验证**：确保 `tsc --noEmit` 无错误，服务能正常启动

## 改造时的注意事项

- **不改变运行时行为**：这是纯重构，功能不变
- **小步提交**：每个 Phase 独立可提交
- **保留现有测试**：如果有测试，确保重构后仍通过
- **import 路径更新**：重命名文件后，全局搜索并更新所有 import
