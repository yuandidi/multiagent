# Module: workflow

## Purpose
可视化工作流编排引擎。将 JSON Graph 编译为可执行的 DAG，支持 LLM/HTTP/Code/Condition 等节点类型。

## Key Files
- `node-handlers.ts` — 节点类型处理器注册表（start/llm/http/code/condition/aggregate/end）
- `compiler.ts` — WorkflowGraph JSON → TaskNodeConfig[] 编译器
- `workflow.service.ts` — 编排编译+执行全流程
- `template.ts` — {{变量}} 模板插值引擎

## Patterns
- 注册表模式：`registerNodeHandler` / `getNodeHandler`
- 工作流 JSON 通过 `AgentApp.workflowGraph` 持久化
- 复用现有 DAG 引擎（`dag-executor.ts`）进行拓扑排序和并行执行

## Dependencies
- 依赖: `types/workflow`（类型）, `dag/*`（执行引擎）, `model/gemini.provider`（LLM 节点）
- 被依赖: `api/handlers/workflow.handler`（HTTP API）
