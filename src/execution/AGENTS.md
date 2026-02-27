# Module: execution

## Purpose
Agent 推理执行引擎 — 驱动 Model 思考、工具调用、状态流转的 ReAct 循环核心。

## Key Files
- `agent-executor.ts` — AgentExecutor class，核心推理循环。支持普通和流式两种模式。
- `state-machine.ts` — StateMachine class，管理 AgentState 的合法转移。

## Patterns
- **Class 模式**：两个文件都是有状态的 class
- AgentExecutor 依赖 `MemoryStore` 接口（不是具体实现），通过构造函数注入
- 状态机的转移表定义在 `VALID_TRANSITIONS` 常量中，新增状态需要同时更新转移表
- 流式和非流式推理分别在 `handleThinkingStream` 和 `handleThinking` 方法中

## Conventions
- 每次 `run()` 调用会重置内部状态（steps、totalTokens、stateMachine）
- 通过 EventBus 发射事件通知外部（可选依赖，eventBus 可为 undefined）
- `route()` 方法是纯决策，根据当前状态和模型响应决定下一个状态

## Dependencies
- 依赖: `types`(接口), `tool`(registry+executor), `memory`(MemoryStore), `event-bus`
- 被依赖: `api/handlers`(agent.handler, platform-chat.handler), `platform`(app-runtime)

## How to Extend
- 新增 AgentState: 在 `types/execution.ts` 加 enum 值 → `state-machine.ts` 加转移规则 → `agent-executor.ts` 加 switch case
- 切换 MemoryStore 实现: 构造函数传入不同实现即可（DIP）
