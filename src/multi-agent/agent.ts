/**
 * Agent 定义工厂 — 创建 Agent 蓝图（纯配置，不持有状态）
 *
 * Agent 是 Multi-Agent 系统的最小单元：
 *   角色（role） + 能力（tools） + 模型（modelName） → 一个自治体
 */

import { AgentConfig } from '../types';

export function defineAgent(config: AgentConfig): AgentConfig {
  if (!config.name) throw new Error('Agent name is required');
  if (!config.systemPrompt) throw new Error('Agent systemPrompt is required');

  return {
    maxSteps: 10,
    modelName: 'gemini-2.5-flash',
    ...config,
    role: config.role || config.name,
  };
}
