/**
 * 工作流节点处理器实现
 *
 * 职责：每种节点类型的执行逻辑（纯业务）
 * 类型契约在 types/workflow.ts，注册表在 node-registry.ts
 */
import {
  LLMNodeConfig,
  HTTPNodeConfig,
  CodeNodeConfig,
  ConditionNodeConfig,
  AggregateNodeConfig,
  EndNodeConfig,
  AgentNodeConfig,
  ConditionResult,
} from '../types';
import { compileWorkflow } from './compiler';
import { executeDAG } from '../dag/dag-executor';
import { renderTemplate, flattenInputs } from './template';
import { registerNodeHandler } from './node-registry';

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
        const condResult: ConditionResult = { kind: 'condition', matchedHandle: cond.handleId, value: flatInputs };
        return condResult;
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
  const fallback: ConditionResult = {
    kind: 'condition',
    matchedHandle: config.fallbackHandleId ?? null,
    value: flatInputs,
  };
  return fallback;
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

// ─── Agent 节点 ───

registerNodeHandler('agent', async (node, inputs, ctx) => {
  const config = node.config as AgentNodeConfig;
  const flatInputs = flattenInputs(inputs);
  const start = Date.now();

  const values = Object.values(flatInputs).filter(v => v !== undefined);
  const userMessage = values.map(v => typeof v === 'string' ? v : JSON.stringify(v)).join('\n\n');

  ctx.logger.info('Agent node executing', {
    nodeId: node.id,
    agentName: config.agentName,
    role: config.role,
    hasInnerWorkflow: !!config.innerWorkflow,
    inputLength: userMessage.length,
  });

  try {
    let output: string;

    if (config.innerWorkflow && config.innerWorkflow.nodes.length > 0) {
      const subResult = await executeDAG(
        compileWorkflow(config.innerWorkflow, ctx, userMessage, ctx.logger),
        ctx.logger,
      );
      const endNode = config.innerWorkflow.nodes.find(n => n.type === 'end');
      const endOutput = endNode ? subResult.nodes[endNode.id]?.result : undefined;
      output = typeof endOutput === 'string' ? endOutput : JSON.stringify(endOutput ?? '');
    } else {
      output = await ctx.callLLM({
        model: config.modelName,
        systemPrompt: config.systemPrompt,
        userMessage,
        temperature: config.temperature,
      });
    }

    ctx.logger.info('Agent node completed', {
      nodeId: node.id,
      agentName: config.agentName,
      durationMs: Date.now() - start,
      outputLength: output.length,
    });

    return output;
  } catch (err) {
    ctx.logger.error('Agent node failed', {
      nodeId: node.id,
      agentName: config.agentName,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - start,
    });
    throw err;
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
