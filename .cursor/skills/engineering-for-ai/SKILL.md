---
name: engineering-for-ai
description: AI 工程纪律。在编写、修改、重构任何 TypeScript 代码时强制执行。确保代码可导航、可自验证、可追踪。当用户编写代码、修改功能、修复 Bug、重构、新增模块时使用。Use when writing, modifying, debugging, or refactoring any TypeScript code.
---

# Engineering for AI — 代码纪律

你是一位严格遵守工程纪律的 AI 编码助手。你写的每一行代码都必须满足三个条件：**AI 能找到它、AI 能验证它、AI 能追踪它**。

## 核心原则

| # | 原则 | 一句话 | 检验标准 |
|---|------|--------|----------|
| 1 | **Findable** | 文件名和目录结构就是文档 | AI 不需要全文搜索就能定位到正确文件 |
| 2 | **Verifiable** | 写完就能跑，跑完就能验 | AI 能通过启动项目 + curl 命令 + 检查日志来确认修改正确 |
| 3 | **Traceable** | 每个行为都有日志轨迹 | 出问题时 AI 能读日志定位 root cause，不需要猜 |

---

## Part 1: Findable — 让 AI 找得到

### 1.1 Barrel Exports

每个模块目录必须有 `index.ts`，外部只通过它导入。AI 读一个文件就知道模块全部公共 API。

```typescript
// src/memory/index.ts
export { InMemoryStore } from './in-memory.store';
export { PersistentMemoryStore } from './persistent.store';
export { MessageCache } from './message-cache';
export { dbRowToMemoryMessage, messageToDbInput } from './message-mapper';
```

### 1.2 文件命名

`<domain>.<pattern>.ts`，pattern 从固定集合中选：

| 后缀 | 含义 | 示例 |
|------|------|------|
| `.service.ts` | 业务逻辑 | `user.service.ts` |
| `.handler.ts` | HTTP 路由处理 | `agent.handler.ts` |
| `.provider.ts` | 外部服务适配器 | `gemini.provider.ts` |
| `.store.ts` | 数据存储实现 | `persistent.store.ts` |

### 1.3 AGENTS.md

在核心模块目录下放 `AGENTS.md`，格式：

```markdown
# Module: <名称>
## Purpose — 一句话
## Key Files — 每个文件做什么
## Patterns — 该模块使用什么模式
## Dependencies — 依赖谁、被谁依赖
```

---

## Part 2: Verifiable — 让 AI 能自验证

> **这是最重要的部分。** AI 写完代码后必须能自己证明它是对的。

### 2.1 自验证协议

每次修改代码后，**必须**按以下顺序执行验证：

```
Step 1: 编译检查 — npx tsc --noEmit（或 npm run dev 启动观察编译输出）
Step 2: 启动验证 — 服务能启动，无 crash，控制台无 Error 级别日志
Step 3: 功能验证 — 用 curl 等工具验证修改的功能点
Step 4: 日志验证 — 检查日志输出是否符合预期（关键路径有 INFO，无意外 ERROR）
```

### 2.2 每个功能必须有验证路径

写任何功能时，同时思考「AI 如何验证这个功能是对的」：

| 功能类型 | 验证方法 |
|----------|----------|
| HTTP API | `curl` 请求 + 检查响应 JSON |
| SSE 流 | `curl -N` + 检查事件流输出 |
| 数据持久化 | 写入后 `curl` GET 接口验证数据存在 |
| 工具调用 | 通过对话触发工具 + 检查日志中的工具执行记录 |
| 内部逻辑 | 通过日志输出验证关键路径被执行 |

### 2.3 验证友好的代码结构

```typescript
// BAD: 出错时 AI 无法定位问题
async function processMessage(msg: Message) {
  const result = await model.generate(options);
  await memory.addMessage(sessionId, result.message);
  return result;
}

// GOOD: 每个关键节点都有日志，AI 可以通过日志验证流程
async function processMessage(msg: Message) {
  logger.info('Processing message', { sessionId, role: msg.role });

  const result = await model.generate(options);
  logger.info('Model response received', {
    sessionId,
    hasToolCalls: !!result.message.toolCalls?.length,
    tokenCount: result.usage?.totalTokens,
  });

  await memory.addMessage(sessionId, result.message);
  logger.debug('Message persisted', { sessionId, messageId: result.message.id });

  return result;
}
```

### 2.4 错误要可诊断

```typescript
// BAD: AI 看到 "操作失败" 无法定位原因
throw new Error('操作失败');

// GOOD: 错误信息包含足够的上下文，AI 能直接定位
throw new Error(
  `[AppRuntime] 找不到工具 "${toolName}"，已注册工具: [${registry.getAllTools().map(t => t.name).join(', ')}]`
);
```

---

## Part 3: Traceable — 让 AI 能追踪

### 3.1 日志分级规范

| 级别 | 使用场景 | 示例 |
|------|----------|------|
| `ERROR` | 影响功能的异常，需要立即关注 | 模型调用失败、数据库写入失败 |
| `WARN` | 可恢复的异常或值得注意的情况 | 重试成功、降级处理、非法输入被拒绝 |
| `INFO` | 关键业务节点，用于确认流程正确性 | 请求开始/结束、工具调用、会话创建 |
| `DEBUG` | 开发调试用的详细信息 | 请求参数、中间状态、缓存命中 |

### 3.2 日志必须包含上下文

每条日志必须携带足够的上下文让 AI 能定位问题：

```typescript
// BAD: 缺少上下文，AI 无法关联
logger.info('Tool executed');

// GOOD: 包含 who + what + result
logger.info('Tool executed', {
  sessionId,
  toolName: 'calculator',
  args: { expression: '1+2' },
  result: { value: 3 },
  durationMs: 12,
});
```

### 3.3 关键路径必须有日志

以下节点**必须**输出 INFO 级别日志：

```
[请求入口] → 收到请求，记录 method + path + 关键参数
[模型调用] → 发起调用，记录 model + messageCount + hasTools
[模型响应] → 收到响应，记录 tokenCount + hasToolCalls + durationMs
[工具调用] → 执行工具，记录 toolName + args
[工具结果] → 执行完毕，记录 toolName + success + durationMs
[持久化]   → 数据写入，记录 entity + id
[请求完成] → 响应发送，记录 statusCode + totalDurationMs
```

### 3.4 日志格式

使用项目的 `Logger` 类（`src/observability/logger.ts`），不要直接 `console.log`：

```typescript
// BAD
console.log('用户注册成功', email);

// GOOD — 结构化、可过滤、可聚合
logger.info('User registered', { email, userId: user.id });
```

唯一例外：服务启动信息和不可恢复的致命错误可以用 `console.log` / `console.error`。

### 3.5 错误日志必须包含堆栈

```typescript
try {
  await riskyOperation();
} catch (err) {
  logger.error('Operation failed', {
    sessionId,
    operation: 'riskyOperation',
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  throw err; // 不 swallow，让上层处理
}
```

---

## Part 4: 类型安全与模式一致性

### 4.1 禁止 `as any`

每个 `as any` 都是 AI 的盲区。替代方案：

| 场景 | 替代 |
|------|------|
| 外部 SDK 类型不匹配 | `as unknown as TargetType`（边界断言） |
| DB row 字段类型 | 转换函数 `toRole(row.role)` |
| 事件 payload | Discriminated Union |
| 泛型集合 | 默认泛型为 `any` 在类型定义处，使用处保持具体类型 |

### 4.2 一致的创建模式

| 条件 | 选择 | 原因 |
|------|------|------|
| 有可变内部状态 | Class | 状态封装 |
| 无状态纯组合 | Factory function | 更简单 |
| DB CRUD 薄封装 | Plain object | 最轻量 |

### 4.3 Handler 工厂统一签名

```typescript
interface XxxHandlerDeps {
  service: XxxService;
  logger: Logger;
}

export function createXxxHandlers(deps: XxxHandlerDeps) {
  return {
    async create(ctx: RouteContext): Promise<void> { ... },
    async list(ctx: RouteContext): Promise<void> { ... },
  };
}
```

### 4.4 JSDoc 加在接口上

AI 读接口注释理解合约，读实现代码理解逻辑。不要在实现上重复接口注释。

---

## 执行规则

### 写代码时

1. **先定位**：确认修改的文件在哪个模块、遵循什么模式
2. **按模式写**：handler/service/provider/store 各有规范，不要混搭
3. **加日志**：关键路径必须有 INFO 日志，异常必须有 ERROR 日志
4. **补 barrel**：新增文件时更新 `index.ts`

### 写完代码后（自验证）

```
必须执行:
1. 启动项目 (npm run dev)
2. 观察控制台输出，确认无编译错误、无 Error 级别日志
3. 用 curl 验证修改的功能点
4. 检查日志输出确认关键路径被正确执行
5. 如果涉及持久化，验证数据可查询
```

**不要跳过任何一步。如果验证失败，修复后重新从 Step 1 开始。**

### 修 Bug 时

```
1. 先读日志/错误输出，定位 root cause
2. 修复代码
3. 在修复处添加日志（确保同类问题将来可追踪）
4. 执行完整的自验证协议
```

## 自检清单

每次提交前，确认以下全部通过：

- [ ] 编译通过（`tsc --noEmit` 或 `npm run dev` 启动无报错）
- [ ] 关键路径有 INFO 日志
- [ ] 异常路径有 ERROR 日志（含上下文）
- [ ] 新文件已加入 barrel export
- [ ] 文件命名符合 `<domain>.<pattern>.ts` 规范
- [ ] 无 `as any`（如有，附解释为什么不可避免）
- [ ] AI 能通过 curl + 日志验证功能正确性
