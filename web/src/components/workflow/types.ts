export type NodeType = 'start' | 'llm' | 'http' | 'code' | 'condition' | 'aggregate' | 'agent' | 'end';

/** 外层画布可用的节点（Agent 编排） */
export const OUTER_NODE_TYPES: NodeTypeInfo[] = [
  { type: 'start', label: 'Start', color: '#22c55e', icon: '▶', category: 'flow' },
  { type: 'agent', label: 'Agent', color: '#f59e0b', icon: '⚡', category: 'agent' },
  { type: 'end', label: 'End', color: '#ef4444', icon: '■', category: 'flow' },
];

/** 内层画布可用的节点（Agent 内部工作流） */
export const INNER_NODE_TYPES: NodeTypeInfo[] = [
  { type: 'start', label: 'Start', color: '#22c55e', icon: '▶', category: 'flow' },
  { type: 'llm', label: 'LLM', color: '#8b5cf6', icon: '◎', category: 'process' },
  { type: 'code', label: 'Code', color: '#06b6d4', icon: '{ }', category: 'process' },
  { type: 'http', label: 'HTTP', color: '#3b82f6', icon: '⇄', category: 'process' },
  { type: 'condition', label: 'Condition', color: '#f97316', icon: '◇', category: 'flow' },
  { type: 'aggregate', label: 'Aggregate', color: '#64748b', icon: '⊕', category: 'process' },
  { type: 'end', label: 'End', color: '#ef4444', icon: '■', category: 'flow' },
];

export interface NodeTypeInfo {
  type: NodeType;
  label: string;
  color: string;
  icon: string;
  category: 'flow' | 'process' | 'agent';
}

export type RunStatus = 'idle' | 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export interface WorkflowNodeData {
  label: string;
  nodeType: NodeType;
  config: Record<string, unknown>;
  color: string;
  icon: string;
  runStatus?: RunStatus;
}

export interface WorkflowGraph {
  nodes: SerializedNode[];
  edges: SerializedEdge[];
}

export interface SerializedNode {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  label: string;
  config: Record<string, unknown>;
}

export interface SerializedEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
}

export interface NodeResult {
  nodeId: string;
  nodeType: NodeType;
  label: string;
  output: unknown;
  durationMs: number;
  status: 'completed' | 'failed' | 'skipped';
  error?: string;
}

export interface WorkflowResult {
  success: boolean;
  output: unknown;
  nodeResults: NodeResult[];
  totalDurationMs: number;
}
