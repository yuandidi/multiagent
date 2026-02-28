/**
 * 可视化工作流的类型定义
 *
 * 核心概念：
 *   WorkflowGraph = 前端编辑器保存的 JSON（可序列化）
 *   WorkflowCompiler = JSON → TaskNodeConfig[]（可执行）
 */

import { Logger } from '../observability/logger';
import { ModelProvider } from './model';
import { TaskStatus } from './dag';

// ─── 节点类型 ───

export type WorkflowNodeType =
  | 'start'      // 入口节点（接收用户输入）
  | 'llm'        // LLM 推理节点
  | 'http'       // HTTP 请求节点
  | 'code'       // JavaScript 代码执行节点
  | 'condition'  // 条件分支节点
  | 'aggregate'  // 变量聚合节点（合并多个上游输出）
  | 'agent'      // 自治 Agent 节点（ReAct 循环 + 工具调用）
  | 'end';       // 终止节点（输出最终结果）

// ─── 节点配置（各类型独有的参数） ───

export interface StartNodeConfig {
  /** 输入变量名（默认 "input"） */
  variableName?: string;
}

export interface LLMNodeConfig {
  /** 模型标识（默认使用 App 配置的模型） */
  model?: string;
  /** 系统提示词 */
  systemPrompt: string;
  /**
   * 用户提示词模板，支持 {{变量名}} 插值
   * 例如: "请总结以下文章：\n{{article}}"
   */
  userPromptTemplate: string;
  temperature?: number;
  maxTokens?: number;
}

export interface HTTPNodeConfig {
  /** HTTP 方法 */
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** URL 模板，支持 {{变量名}} 插值 */
  urlTemplate: string;
  /** 请求头 */
  headers?: Record<string, string>;
  /** 请求体模板（JSON 字符串），支持 {{变量名}} 插值 */
  bodyTemplate?: string;
  /** 超时 ms */
  timeoutMs?: number;
}

export interface CodeNodeConfig {
  /**
   * JavaScript 代码字符串
   * 可通过 `inputs` 对象访问上游输出
   * 最后一行表达式的值作为节点输出
   *
   * 示例:
   *   const data = inputs.http_1;
   *   data.items.filter(i => i.score > 0.8);
   */
  code: string;
}

export interface ConditionNodeConfig {
  /**
   * 条件表达式列表（按顺序匹配，第一个为 true 的走对应分支）
   * 每个条件对应一条输出边，通过 edge.sourceHandle 关联
   */
  conditions: Array<{
    /** 条件标签（用于 UI 展示） */
    label: string;
    /**
     * JavaScript 表达式，返回 boolean
     * 可通过 `inputs` 访问上游输出
     * 示例: "inputs.score > 0.8"
     */
    expression: string;
    /** 对应的输出 handle ID */
    handleId: string;
  }>;
  /** 无条件匹配时的 fallback handle ID */
  fallbackHandleId?: string;
}

export interface AggregateNodeConfig {
  /** 聚合策略 */
  strategy: 'concat' | 'merge' | 'array' | 'first';
}

export interface EndNodeConfig {
  /**
   * 输出模板，支持 {{变量名}} 插值
   * 不填则直接透传上游输入
   */
  outputTemplate?: string;
}

export interface AgentNodeConfig {
  /** Agent 名称 */
  agentName: string;
  /** Agent 角色描述 */
  role: string;
  /** Agent 系统提示词（简单模式下直接作为 LLM system prompt） */
  systemPrompt: string;
  /** LLM 模型 */
  modelName?: string;
  /**
   * 内部子工作流（点进 Agent 编排的内部流程）
   * 为空时走简单模式（单次 LLM 调用）
   */
  innerWorkflow?: WorkflowGraph;
  temperature?: number;
}

// ─── 节点配置的联合映射 ───

export interface WorkflowNodeConfigMap {
  start: StartNodeConfig;
  llm: LLMNodeConfig;
  http: HTTPNodeConfig;
  code: CodeNodeConfig;
  condition: ConditionNodeConfig;
  aggregate: AggregateNodeConfig;
  agent: AgentNodeConfig;
  end: EndNodeConfig;
}

// ─── 工作流节点 ───

export interface WorkflowNode<T extends WorkflowNodeType = WorkflowNodeType> {
  id: string;
  type: T;
  /** 节点在画布上的位置 */
  position: { x: number; y: number };
  /** 节点显示名称 */
  label: string;
  /** 类型特定的配置 */
  config: WorkflowNodeConfigMap[T];
}

// ─── 工作流边（连线） ───

export interface WorkflowEdge {
  id: string;
  /** 源节点 ID */
  source: string;
  /** 目标节点 ID */
  target: string;
  /** 源节点的输出 handle（条件分支节点用来区分不同分支） */
  sourceHandle?: string;
}

// ─── 完整的工作流图定义 ───

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

// ─── 工作流执行相关 ───

export interface WorkflowExecutionInput {
  /** 用户输入（传给 start 节点） */
  input: string;
  /** 额外变量 */
  variables?: Record<string, unknown>;
}

export interface WorkflowNodeResult {
  nodeId: string;
  nodeType: WorkflowNodeType;
  label: string;
  output: unknown;
  durationMs: number;
  status: 'completed' | 'failed' | 'skipped';
  error?: string;
}

export interface WorkflowExecutionResult {
  success: boolean;
  output: unknown;
  nodeResults: WorkflowNodeResult[];
  totalDurationMs: number;
}

// ─── 节点处理器契约 ───

/** 节点处理器的执行签名 */
export type NodeHandler = (
  node: WorkflowNode,
  inputs: Record<string, unknown>,
  context: NodeHandlerContext,
) => Promise<unknown>;

/** 节点处理器的运行时上下文（由 WorkflowService 注入） */
export interface NodeHandlerContext {
  callLLM: (options: {
    model?: string;
    systemPrompt: string;
    userMessage: string;
    temperature?: number;
    maxTokens?: number;
  }) => Promise<string>;
  /** 原始 ModelProvider，供 Agent 节点创建 AgentExecutor */
  model: ModelProvider;
  logger: Logger;
  /** 可选：节点状态变更回调，由 SSE 执行链路注入，用于实时推送内部节点状态 */
  onNodeStatusChange?: (nodeId: string, status: TaskStatus, result?: unknown, error?: string) => void;
}

// ─── 条件分支结果（消除魔法属性） ───

/** Condition 节点的类型安全返回值 */
export interface ConditionResult {
  kind: 'condition';
  matchedHandle: string | null;
  value: Record<string, unknown>;
  /** 编译器填充：应被跳过的下游节点 ID 列表 */
  skipTargets?: string[];
}
