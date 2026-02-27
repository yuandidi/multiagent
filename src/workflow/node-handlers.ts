/**
 * 工作流节点处理器实现
 *
 * 职责：每种节点类型的执行逻辑（纯业务）
 * 注册表职责在 node-registry.ts 中
 */
import {
  WorkflowNode,
  LLMNodeConfig,
  HTTPNodeConfig,
  CodeNodeConfig,
  ConditionNodeConfig,
  AggregateNodeConfig,
  EndNodeConfig,
} from '../types';
import { renderTemplate } from './template';
import { Logger } from '../observability/logger';
import { registerNodeHandler } from './node-registry';

export type NodeHandler = (
  node: WorkflowNode,
  inputs: Record<string, unknown>,
  context: NodeHandlerContext,
) => Promise<unknown>;

export interface NodeHandlerContext {
  callLLM: (options: {
    model?: string;
    systemPrompt: string;
    userMessage: string;
    temperature?: number;
    maxTokens?: number;
  }) => Promise<string>;
  logger: Logger;
}

// ─── Start 节点 ───

registerNodeHandler('start', async (node, inputs, ctx) => {
  const value = inputs.__workflow_input ?? '';
  ctx.logger.debug('Start node', { nodeId: node.id, inputLength: typeof value === 'string' ? value.length : 0 });
  return value;
});

// ─── LLM 节点 ───

registerNodeHandler('llm', async (node, inputs, ctx) => {
  const config = node.config as LLMNodeConfig;
  const flatInputs = flattenInputs(inputs);
  const userMessage = renderTemplate(config.userPromptTemplate, flatInputs);
  const start = Date.now();

  ctx.logger.info('LLM node executing', {
    nodeId: node.id,
    model: config.model,
    promptLength: userMessage.length,
  });

  try {
    const result = await ctx.callLLM({
      model: config.model,
      systemPrompt: config.systemPrompt,
      userMessage,
      temperature: config.temperature,
      maxTokens: config.maxTokens,
    });

    ctx.logger.info('LLM node completed', {
      nodeId: node.id,
      outputLength: result.length,
      durationMs: Date.now() - start,
    });

    return result;
  } catch (err) {
    ctx.logger.error('LLM node failed', {
      nodeId: node.id,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - start,
    });
    throw err;
  }
});

// ─── HTTP 节点 ───

registerNodeHandler('http', async (node, inputs, ctx) => {
  const config = node.config as HTTPNodeConfig;
  const flatInputs = flattenInputs(inputs);
  const url = renderTemplate(config.urlTemplate, flatInputs);
  const timeout = config.timeoutMs ?? 30_000;
  const start = Date.now();

  ctx.logger.info('HTTP node executing', { nodeId: node.id, method: config.method, url });

  const fetchOptions: RequestInit = {
    method: config.method,
    headers: config.headers,
    signal: AbortSignal.timeout(timeout),
  };

  if (config.bodyTemplate && ['POST', 'PUT'].includes(config.method)) {
    fetchOptions.body = renderTemplate(config.bodyTemplate, flatInputs);
    fetchOptions.headers = {
      'Content-Type': 'application/json',
      ...fetchOptions.headers,
    };
  }

  try {
    const response = await fetch(url, fetchOptions);
    const contentType = response.headers.get('content-type') || '';

    let body: unknown;
    if (contentType.includes('application/json')) {
      body = await response.json();
    } else {
      body = await response.text();
    }

    ctx.logger.info('HTTP node completed', {
      nodeId: node.id,
      status: response.status,
      durationMs: Date.now() - start,
    });

    return { status: response.status, headers: Object.fromEntries(response.headers.entries()), body };
  } catch (err) {
    ctx.logger.error('HTTP node failed', {
      nodeId: node.id,
      url,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - start,
    });
    throw err;
  }
});

// ─── Code 节点 ───

registerNodeHandler('code', async (node, inputs, ctx) => {
  const config = node.config as CodeNodeConfig;
  const flatInputs = flattenInputs(inputs);
  const start = Date.now();

  ctx.logger.debug('Code node executing', { nodeId: node.id, codeLength: config.code.length });

  try {
    const fn = new Function('inputs', `"use strict";\n${config.code}`);
    const result = fn(flatInputs);

    ctx.logger.debug('Code node completed', { nodeId: node.id, durationMs: Date.now() - start });
    return result;
  } catch (err) {
    ctx.logger.error('Code node failed', {
      nodeId: node.id,
      error: err instanceof Error ? err.message : String(err),
      codePreview: config.code.slice(0, 100),
    });
    throw err;
  }
});

// ─── Condition 节点 ───

registerNodeHandler('condition', async (node, inputs, ctx) => {
  const config = node.config as ConditionNodeConfig;
  const flatInputs = flattenInputs(inputs);

  for (const cond of config.conditions) {
    try {
      const evalFn = new Function('inputs', `"use strict"; return (${cond.expression});`);
      const result = evalFn(flatInputs);
      if (result) {
        ctx.logger.info('Condition matched', { nodeId: node.id, label: cond.label, handleId: cond.handleId });
        return { __conditionResult: true, matchedHandle: cond.handleId, value: flatInputs };
      }
    } catch (err) {
      ctx.logger.error('Condition expression error', {
        nodeId: node.id,
        expression: cond.expression,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  ctx.logger.info('Condition fallback', { nodeId: node.id, fallback: config.fallbackHandleId });
  return {
    __conditionResult: true,
    matchedHandle: config.fallbackHandleId ?? null,
    value: flatInputs,
  };
});

// ─── Aggregate 节点 ───

registerNodeHandler('aggregate', async (node, inputs, ctx) => {
  const config = node.config as AggregateNodeConfig;
  const values = Object.values(inputs).filter(v => v !== undefined);

  ctx.logger.debug('Aggregate node', {
    nodeId: node.id,
    strategy: config.strategy,
    inputCount: values.length,
  });

  switch (config.strategy) {
    case 'merge':
      return Object.assign({}, ...values.map(v => (typeof v === 'object' ? v : { value: v })));
    case 'array':
      return values;
    case 'first':
      return values[0];
    default:
      return values;
  }
});

// ─── End 节点 ───

registerNodeHandler('end', async (node, inputs, ctx) => {
  const config = node.config as EndNodeConfig;
  const flatInputs = flattenInputs(inputs);

  let output: unknown;
  if (config.outputTemplate) {
    output = renderTemplate(config.outputTemplate, flatInputs);
  } else {
    const values = Object.values(flatInputs).filter(v => v !== undefined);
    output = values.length === 1 ? values[0] : flatInputs;
  }

  ctx.logger.info('End node', {
    nodeId: node.id,
    outputType: typeof output,
    outputLength: typeof output === 'string' ? output.length : undefined,
  });

  return output;
});

// ─── 工具函数 ───

export function flattenInputs(inputs: Record<string, unknown>): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(inputs)) {
    flat[key] = value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [subKey, subValue] of Object.entries(value as Record<string, unknown>)) {
        flat[`${key}.${subKey}`] = subValue;
      }
    }
  }
  return flat;
}
