/**
 * WorkflowPlanner — AI 自动编排工作流
 *
 * 两阶段生成：
 *   Phase 1: planAgents     — 规划 Agent 拓扑（谁做什么、串并行关系）
 *   Phase 2: planInnerWorkflow — 为每个 Agent 生成内部工作流
 *   assemble: assembleGraph — 合并为完整 WorkflowGraph
 */

import { ModelProvider, WorkflowGraph, WorkflowNode, WorkflowEdge } from '../types';
import { Logger } from '../observability/logger';

// ─── Types ───

export interface PlannerDeps {
  model: ModelProvider;
  logger: Logger;
  plannerModel?: string;
}

interface AgentPlan {
  name: string;
  role: string;
  systemPrompt: string;
  dependsOn: string[];
}

// ─── Public API ───

/**
 * 完整生成：Agent 拓扑 + 所有 Agent 的内部工作流（原有行为，保留兼容）
 */
export async function generateWorkflow(
  task: string,
  deps: PlannerDeps,
): Promise<WorkflowGraph> {
  const log = deps.logger.child('WorkflowPlanner');
  const start = Date.now();

  log.info('Workflow generation started', { taskLength: task.length });

  const agents = await planAgents(task, deps);
  log.info('Phase 1 completed: agent topology', {
    agentCount: agents.length,
    agents: agents.map(a => ({ name: a.name, dependsOn: a.dependsOn })),
  });

  await sleep(2000);

  const innerWorkflows = new Map<string, WorkflowGraph>();
  for (let i = 0; i < agents.length; i++) {
    const agent = agents[i];
    if (i > 0) await sleep(2000);
    const inner = await planInnerWorkflow(agent, task, deps);
    innerWorkflows.set(agent.name, inner);
    log.debug('Phase 2: inner workflow generated', {
      agent: agent.name,
      index: i + 1,
      total: agents.length,
      nodeCount: inner.nodes.length,
      edgeCount: inner.edges.length,
    });
  }

  const graph = assembleGraph(agents, innerWorkflows);

  log.info('Workflow generation completed', {
    totalNodes: graph.nodes.length,
    totalEdges: graph.edges.length,
    durationMs: Date.now() - start,
  });

  return graph;
}

/**
 * 仅生成外层 Agent 拓扑（不含内部工作流），供用户逐个深入编辑
 */
export async function generateAgentsOnly(
  task: string,
  deps: PlannerDeps,
): Promise<WorkflowGraph> {
  const log = deps.logger.child('WorkflowPlanner');
  const start = Date.now();

  log.info('Agent topology generation started', { taskLength: task.length });

  const agents = await planAgents(task, deps);
  log.info('Agent topology completed', {
    agentCount: agents.length,
    agents: agents.map(a => ({ name: a.name, dependsOn: a.dependsOn })),
  });

  const graph = assembleGraph(agents, new Map());

  log.info('Agent topology assembled', {
    totalNodes: graph.nodes.length,
    totalEdges: graph.edges.length,
    durationMs: Date.now() - start,
  });

  return graph;
}

/**
 * 为单个 Agent 生成内部工作流
 */
export async function generateInnerForAgent(
  agentInfo: { name: string; role: string; systemPrompt: string },
  taskContext: string,
  deps: PlannerDeps,
): Promise<WorkflowGraph> {
  const log = deps.logger.child('WorkflowPlanner');
  const start = Date.now();

  log.info('Inner workflow generation started', { agent: agentInfo.name });

  const inner = await planInnerWorkflow(
    { ...agentInfo, dependsOn: [] },
    taskContext,
    deps,
  );

  log.info('Inner workflow generated', {
    agent: agentInfo.name,
    nodeCount: inner.nodes.length,
    edgeCount: inner.edges.length,
    durationMs: Date.now() - start,
  });

  return inner;
}

// ─── Phase 1: Plan Agent Topology ───

const PHASE1_SYSTEM_PROMPT = `You are a workflow architect. Given a user's task, decompose it into a team of specialized AI agents.

## Output Format
Return ONLY a JSON array (no markdown, no explanation):
[
  {
    "name": "agent_name",
    "role": "one-line role description",
    "systemPrompt": "detailed instructions for this agent",
    "dependsOn": ["other_agent_name"]
  }
]

## Rules
1. Use snake_case for agent names (e.g. "researcher", "data_analyst")
2. dependsOn is an array of agent names whose output this agent needs. Empty array = no dependencies (can run in parallel with others).
3. Create 2-5 agents. Don't over-decompose simple tasks.
4. Each agent should have a clear, non-overlapping responsibility. NO overlap between agents — each agent's systemPrompt must ONLY cover its own domain.
5. The dependency graph must be a DAG (no cycles).
6. Think about which agents can work in parallel (no dependencies between them) vs which need sequential input.
7. IMPORTANT: If the user's task is in Chinese, each agent's systemPrompt MUST instruct the agent to respond in Chinese. Match the language of the input task.

## Example
Task: "Write a technical blog post about WebAssembly"
[
  { "name": "researcher", "role": "Technical researcher", "systemPrompt": "Research WebAssembly: history, key concepts, use cases, performance benchmarks. Output structured bullet points.", "dependsOn": [] },
  { "name": "outline_writer", "role": "Content strategist", "systemPrompt": "Based on the research material, create a detailed blog post outline with sections and key points for each.", "dependsOn": ["researcher"] },
  { "name": "draft_writer", "role": "Technical writer", "systemPrompt": "Write the full blog post following the outline. Use clear language, include code examples where appropriate.", "dependsOn": ["outline_writer"] },
  { "name": "editor", "role": "Editor", "systemPrompt": "Review and polish the draft. Fix grammar, improve clarity, ensure technical accuracy. Output the final version.", "dependsOn": ["draft_writer"] }
]`;

async function planAgents(task: string, deps: PlannerDeps): Promise<AgentPlan[]> {
  const log = deps.logger.child('PlanAgents');
  const plannerModel = deps.plannerModel || process.env.PLANNER_MODEL || process.env.DASHSCOPE_MODEL || 'qwen-plus';

  const result = await callWithRetry(
    () => deps.model.generate({
      model: plannerModel,
      messages: [
        { role: 'system', content: PHASE1_SYSTEM_PROMPT },
        { role: 'user', content: task },
      ],
      temperature: 0,
    }),
    'planAgents',
    log,
  );

  const raw = result.message.content.trim();
  log.debug('Phase 1 raw output', { output: raw.slice(0, 500) });

  const agents = parseJsonFromLLM<AgentPlan[]>(raw);

  if (!Array.isArray(agents) || agents.length === 0) {
    throw new Error('Phase 1 failed: LLM did not return a valid agent array');
  }

  for (const agent of agents) {
    if (!agent.name || !agent.role || !agent.systemPrompt) {
      throw new Error(`Phase 1 failed: agent missing required fields: ${JSON.stringify(agent)}`);
    }
    agent.dependsOn = agent.dependsOn || [];
  }

  return agents;
}

// ─── Phase 2: Plan Inner Workflow per Agent ───

const PHASE2_SYSTEM_PROMPT = `You are a workflow architect designing the internal processing pipeline for an AI agent. Your goal is to create a rich, multi-step workflow that breaks the agent's task into meaningful sub-steps.

## Available Node Types
- "start": Entry point. Config: { "variableName": "input" }
- "llm": LLM call. Config: { "systemPrompt": "...", "userPromptTemplate": "{{input}}" }
  - userPromptTemplate supports {{variableName}} interpolation from upstream node outputs
  - Each LLM node should focus on ONE specific sub-task (e.g. extract, analyze, rewrite, summarize)
- "code": JavaScript execution. Config: { "code": "return inputs.someKey;" }
  - Access upstream outputs via the 'inputs' object. Useful for formatting, filtering, merging data.
  - Code nodes can concatenate strings: return inputs.a + '\\n' + inputs.b;
- "aggregate": Merge multiple upstream outputs. Config: { "strategy": "concat" }
  - Strategies: "concat" (join all string outputs with newlines — PREFERRED for text pipelines), "array" (collect as array), "first" (take first)
  - Use when multiple parallel branches need to be combined
- "end": Output point. Config: { "outputTemplate": "" }
  - Empty outputTemplate passes through upstream input

## Output Format
Return ONLY a JSON object (no markdown, no explanation):
{
  "nodes": [
    { "id": "unique_id", "type": "start|llm|code|aggregate|end", "label": "Display Name", "config": { ... } }
  ],
  "edges": [
    { "id": "edge_id", "source": "source_node_id", "target": "target_node_id" }
  ]
}

## Rules
1. Always include exactly one "start" node and one "end" node.
2. Every node must be reachable from "start" and must lead to "end".
3. Create 4-8 nodes total (including start/end). Break the agent's task into multiple meaningful steps.
4. NEVER use a single LLM node to do everything. Decompose into specialized sub-tasks:
   - Step 1: Extract/understand the input
   - Step 2-N: Process, analyze, transform, enrich (use multiple LLM or code nodes)
   - Final: Format and output
5. Use parallel branches (multiple nodes from same source) when sub-tasks are independent.
6. Use "code" nodes for data transformation, formatting, or conditional logic.
7. Use "aggregate" with strategy "concat" to merge parallel branch text outputs before the next step.
8. Node IDs should be descriptive (e.g. "llm_extract_key_points", "code_format_output").
9. Each LLM node's systemPrompt should be specific and focused on its sub-task.
10. STRICT SCOPE: Only design steps within THIS agent's role. Do NOT include analysis steps that belong to other agents in the team. If this agent is a "researcher", do NOT add policy analysis or competitive analysis nodes — those are other agents' jobs.
11. DO NOT use "http" nodes. All data must be generated via LLM reasoning or code transformation. External API calls are not supported.
12. When the user input is in Chinese, ALL LLM systemPrompts MUST instruct the model to respond in Chinese. Match the language of the input.

## Example 1: Multi-step researcher
Agent role: "Technical researcher"
Agent system prompt: "Research the given topic and produce a comprehensive analysis."

{
  "nodes": [
    { "id": "start", "type": "start", "label": "Start", "config": { "variableName": "input" } },
    { "id": "llm_key_concepts", "type": "llm", "label": "Extract Key Concepts", "config": { "systemPrompt": "Identify and list the 5-8 most important concepts, terms, and ideas related to the given topic. Output as a numbered list with brief definitions.", "userPromptTemplate": "Topic: {{input}}" } },
    { "id": "llm_deep_analysis", "type": "llm", "label": "Deep Analysis", "config": { "systemPrompt": "Given a topic and its key concepts, provide an in-depth analysis covering: current state, recent developments, challenges, and opportunities. Be thorough and cite specific examples.", "userPromptTemplate": "Topic: {{input}}\\n\\nKey concepts:\\n{{llm_key_concepts}}" } },
    { "id": "llm_use_cases", "type": "llm", "label": "Use Cases & Applications", "config": { "systemPrompt": "List 5-10 practical use cases and real-world applications. For each, describe the scenario, benefits, and any notable implementations.", "userPromptTemplate": "Topic: {{input}}" } },
    { "id": "aggregate_research", "type": "aggregate", "label": "Merge Research", "config": { "strategy": "concat" } },
    { "id": "llm_synthesize", "type": "llm", "label": "Synthesize Report", "config": { "systemPrompt": "Synthesize the research materials into a well-structured comprehensive report with sections: Overview, Key Concepts, Deep Analysis, Use Cases, and Conclusion. Use clear headings and bullet points.", "userPromptTemplate": "{{aggregate_research}}" } },
    { "id": "end", "type": "end", "label": "End", "config": { "outputTemplate": "" } }
  ],
  "edges": [
    { "id": "e1", "source": "start", "target": "llm_key_concepts" },
    { "id": "e2", "source": "start", "target": "llm_use_cases" },
    { "id": "e3", "source": "llm_key_concepts", "target": "llm_deep_analysis" },
    { "id": "e4", "source": "llm_deep_analysis", "target": "aggregate_research" },
    { "id": "e5", "source": "llm_use_cases", "target": "aggregate_research" },
    { "id": "e6", "source": "aggregate_research", "target": "llm_synthesize" },
    { "id": "e7", "source": "llm_synthesize", "target": "end" }
  ]
}

## Example 2: Writer with review loop
Agent role: "Technical writer"
Agent system prompt: "Write a blog post based on research materials."

{
  "nodes": [
    { "id": "start", "type": "start", "label": "Start", "config": { "variableName": "input" } },
    { "id": "llm_outline", "type": "llm", "label": "Create Outline", "config": { "systemPrompt": "Based on the provided research material, create a detailed blog post outline with: title, section headings, key points for each section, and suggested code examples.", "userPromptTemplate": "{{input}}" } },
    { "id": "llm_draft", "type": "llm", "label": "Write Draft", "config": { "systemPrompt": "Write a complete blog post following the outline. Use engaging language, include code examples, explain concepts clearly for a technical audience.", "userPromptTemplate": "Research:\\n{{input}}\\n\\nOutline:\\n{{llm_outline}}" } },
    { "id": "llm_review", "type": "llm", "label": "Review & Polish", "config": { "systemPrompt": "Review the draft for: technical accuracy, grammar, clarity, engagement. Fix any issues and improve the writing. Ensure smooth transitions between sections. Output the polished final version.", "userPromptTemplate": "{{llm_draft}}" } },
    { "id": "code_format", "type": "code", "label": "Format Output", "config": { "code": "const content = inputs.llm_review || '';\\nreturn '# Final Blog Post\\n\\n' + content;" } },
    { "id": "end", "type": "end", "label": "End", "config": { "outputTemplate": "" } }
  ],
  "edges": [
    { "id": "e1", "source": "start", "target": "llm_outline" },
    { "id": "e2", "source": "llm_outline", "target": "llm_draft" },
    { "id": "e3", "source": "llm_draft", "target": "llm_review" },
    { "id": "e4", "source": "llm_review", "target": "code_format" },
    { "id": "e5", "source": "code_format", "target": "end" }
  ]
}`;

async function planInnerWorkflow(
  agent: AgentPlan,
  taskContext: string,
  deps: PlannerDeps,
): Promise<WorkflowGraph> {
  const log = deps.logger.child(`PlanInner:${agent.name}`);

  const parts = [
    `Agent name: ${agent.name}`,
    `Agent role: ${agent.role}`,
    `Agent system prompt: ${agent.systemPrompt}`,
  ];
  if (taskContext) {
    parts.push(`\nAdditional context / user instructions: ${taskContext}`);
  }
  const isChinese = /[\u4e00-\u9fff]/.test(taskContext || agent.systemPrompt);
  parts.push(
    `\nDesign a detailed multi-step internal workflow for this agent. Break the task into at least 3-4 processing steps (excluding start/end). Use parallel branches where sub-tasks are independent.`,
    `\nSTRICT: Only include steps within this agent's role. Do NOT add steps that belong to other agents.`,
    `Do NOT use "http" nodes.`,
    isChinese ? `The user's task is in Chinese. ALL LLM systemPrompts MUST instruct the model to respond in Chinese (中文).` : '',
  );
  const userMessage = parts.join('\n');

  const plannerModel = deps.plannerModel || process.env.PLANNER_MODEL || process.env.DASHSCOPE_MODEL || 'qwen-plus';

  const result = await callWithRetry(
    () => deps.model.generate({
      model: plannerModel,
      messages: [
        { role: 'system', content: PHASE2_SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.3,
    }),
    `planInner:${agent.name}`,
    log,
  );

  const raw = result.message.content.trim();
  log.debug('Phase 2 raw output', { agent: agent.name, output: raw.slice(0, 500) });

  const parsed = parseJsonFromLLM<{ nodes: InnerNodeRaw[]; edges: InnerEdgeRaw[] }>(raw);

  if (!parsed.nodes || !parsed.edges) {
    throw new Error(`Phase 2 failed for agent "${agent.name}": invalid structure`);
  }

  const nodes: WorkflowNode[] = parsed.nodes.map((n, i) => ({
    id: n.id,
    type: n.type as WorkflowNode['type'],
    label: n.label || n.id,
    position: { x: 0, y: 0 },
    config: n.config || {},
  }));

  const edges: WorkflowEdge[] = parsed.edges.map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
  }));

  layoutGraph(nodes, edges);

  return { nodes, edges };
}

interface InnerNodeRaw {
  id: string;
  type: string;
  label?: string;
  config?: Record<string, unknown>;
}

interface InnerEdgeRaw {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}

// ─── Assemble: AgentPlan[] + inner workflows → WorkflowGraph ───

function assembleGraph(
  agents: AgentPlan[],
  innerWorkflows: Map<string, WorkflowGraph>,
): WorkflowGraph {
  const layers = computeLayers(agents);
  const maxLayer = Math.max(...layers.values(), 0);

  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];

  const startNode: WorkflowNode = {
    id: 'start',
    type: 'start',
    label: 'Start',
    position: { x: 50, y: 250 },
    config: { variableName: 'input' },
  };
  nodes.push(startNode);

  const layerGroups = new Map<number, AgentPlan[]>();
  for (const agent of agents) {
    const layer = layers.get(agent.name) ?? 0;
    const group = layerGroups.get(layer) || [];
    group.push(agent);
    layerGroups.set(layer, group);
  }

  for (let layer = 0; layer <= maxLayer; layer++) {
    const group = layerGroups.get(layer) || [];
    const x = 300 + layer * 280;

    group.forEach((agent, idx) => {
      const totalInLayer = group.length;
      const spacing = 180;
      const startY = 250 - ((totalInLayer - 1) * spacing) / 2;
      const y = startY + idx * spacing;

      const inner = innerWorkflows.get(agent.name) || undefined;

      const agentNode: WorkflowNode = {
        id: `agent_${agent.name}`,
        type: 'agent',
        label: agent.name,
        position: { x, y },
        config: {
          agentName: agent.name,
          role: agent.role,
          systemPrompt: agent.systemPrompt,
          innerWorkflow: inner,
        },
      };
      nodes.push(agentNode);

      if (agent.dependsOn.length === 0) {
        edges.push({
          id: `e_start_${agent.name}`,
          source: 'start',
          target: `agent_${agent.name}`,
        });
      } else {
        for (const dep of agent.dependsOn) {
          edges.push({
            id: `e_${dep}_${agent.name}`,
            source: `agent_${dep}`,
            target: `agent_${agent.name}`,
          });
        }
      }
    });
  }

  const endX = 300 + (maxLayer + 1) * 280;
  const endNode: WorkflowNode = {
    id: 'end_node',
    type: 'end',
    label: 'End',
    position: { x: endX, y: 250 },
    config: { outputTemplate: '' },
  };
  nodes.push(endNode);

  const terminalAgents = agents.filter(a =>
    !agents.some(other => other.dependsOn.includes(a.name)),
  );
  for (const a of terminalAgents) {
    edges.push({
      id: `e_${a.name}_end`,
      source: `agent_${a.name}`,
      target: 'end_node',
    });
  }

  return { nodes, edges };
}

// ─── Auto-Layout ───

function computeLayers(agents: AgentPlan[]): Map<string, number> {
  const layers = new Map<string, number>();
  const nameSet = new Set(agents.map(a => a.name));

  function getLayer(name: string, visited: Set<string>): number {
    if (layers.has(name)) return layers.get(name)!;
    if (visited.has(name)) return 0;
    visited.add(name);

    const agent = agents.find(a => a.name === name);
    if (!agent || agent.dependsOn.length === 0) {
      layers.set(name, 0);
      return 0;
    }

    const validDeps = agent.dependsOn.filter(d => nameSet.has(d));
    if (validDeps.length === 0) {
      layers.set(name, 0);
      return 0;
    }

    const maxDep = Math.max(...validDeps.map(d => getLayer(d, visited)));
    const layer = maxDep + 1;
    layers.set(name, layer);
    return layer;
  }

  for (const agent of agents) {
    getLayer(agent.name, new Set());
  }

  return layers;
}

function layoutGraph(nodes: WorkflowNode[], edges: WorkflowEdge[]): void {
  const inDegree = new Map<string, number>();
  const outEdges = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    outEdges.set(n.id, []);
  }
  for (const e of edges) {
    inDegree.set(e.target, (inDegree.get(e.target) || 0) + 1);
    outEdges.get(e.source)?.push(e.target);
  }

  const layers: string[][] = [];
  const remaining = new Set(nodes.map(n => n.id));

  while (remaining.size > 0) {
    const layer = [...remaining].filter(id => {
      const deg = inDegree.get(id) || 0;
      return deg === 0;
    });

    if (layer.length === 0) {
      for (const id of remaining) {
        layer.push(id);
      }
      remaining.clear();
    } else {
      for (const id of layer) {
        remaining.delete(id);
        for (const target of (outEdges.get(id) || [])) {
          inDegree.set(target, (inDegree.get(target) || 0) - 1);
        }
      }
    }

    layers.push(layer);
  }

  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  for (let col = 0; col < layers.length; col++) {
    const layer = layers[col];
    const x = 50 + col * 220;
    const spacing = 150;
    const startY = 200 - ((layer.length - 1) * spacing) / 2;

    for (let row = 0; row < layer.length; row++) {
      const node = nodeMap.get(layer[row]);
      if (node) {
        node.position = { x, y: startY + row * spacing };
      }
    }
  }
}

// ─── Utilities ───

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 10_000;

async function callWithRetry(
  fn: () => Promise<{ message: { content: string }; usage?: unknown }>,
  label: string,
  logger: Logger,
): Promise<{ message: { content: string }; usage?: unknown }> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimit = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');

      if (!isRateLimit || attempt === MAX_RETRIES) {
        throw err;
      }

      const delayMs = BASE_DELAY_MS * Math.pow(2, attempt);
      logger.warn(`Rate limited on ${label}, retrying in ${(delayMs / 1000).toFixed(0)}s`, {
        attempt: attempt + 1,
        maxRetries: MAX_RETRIES,
        delayMs,
      });
      await sleep(delayMs);
    }
  }
  throw new Error('Unreachable');
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function parseJsonFromLLM<T>(raw: string): T {
  let cleaned = raw.trim();

  const fenceMatch = cleaned.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  const firstBracket = cleaned.search(/[\[{]/);
  if (firstBracket > 0) {
    cleaned = cleaned.slice(firstBracket);
  }

  const lastBracket = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
  if (lastBracket > 0 && lastBracket < cleaned.length - 1) {
    cleaned = cleaned.slice(0, lastBracket + 1);
  }

  return JSON.parse(cleaned);
}
