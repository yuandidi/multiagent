/**
 * Multi-Agent 协作系统类型定义
 *
 * 三层概念：
 *   Agent  — 单个自治体（角色 + 能力 + 知识）
 *   Strategy — 协作模式（sequential / parallel / router）
 *   Team   — Agent 组 + Strategy → 可执行的协作单元
 */

import { Tool } from './tool';
import { ExecutionStep } from './execution';

// ─── Agent ───

export interface AgentConfig {
  name: string;
  role: string;
  systemPrompt: string;
  tools?: Tool[];
  /** LLM 模型名称（传给 ModelProvider.generate） */
  modelName?: string;
  maxSteps?: number;
  temperature?: number;
  retryCount?: number;
  timeoutMs?: number;
}

// ─── Collaboration Strategies ───

export type TeamStrategy =
  | SequentialStrategy
  | ParallelStrategy
  | RouterStrategy;

export interface SequentialStrategy {
  type: 'sequential';
  agents: AgentConfig[];
}

export interface ParallelStrategy {
  type: 'parallel';
  agents: AgentConfig[];
  merge: 'concat' | 'object';
}

export interface RouterStrategy {
  type: 'router';
  classifier: AgentConfig;
  routes: Record<string, AgentConfig>;
  /** 分类失败时的降级路由（默认第一个 route） */
  fallback?: string;
}

// ─── Team ───

export interface TeamConfig {
  name: string;
  strategy: TeamStrategy;
  maxTotalTokens?: number;
  timeoutMs?: number;
}

// ─── Execution Traces ───

export interface AgentTrace {
  agentName: string;
  role: string;
  input: string;
  output: string;
  tokens: number;
  durationMs: number;
  status: 'completed' | 'failed' | 'skipped';
  error?: string;
  steps: ExecutionStep[];
}

export interface TeamExecutionResult {
  success: boolean;
  output: string;
  agentTraces: AgentTrace[];
  routeDecision?: {
    classifier: string;
    selectedRoute: string;
    reason: string;
  };
  totalTokens: number;
  totalDurationMs: number;
  strategy: string;
}
