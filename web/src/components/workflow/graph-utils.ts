import type { Node, Edge } from '@xyflow/react';
import type { NodeTypeInfo, WorkflowNodeData, WorkflowGraph, RunStatus } from './types';

export function toReactFlowNodes(
  graph: WorkflowGraph,
  types: NodeTypeInfo[],
  statusMap?: Record<string, RunStatus>,
): Node[] {
  const typeMap = new Map(types.map(t => [t.type, t]));
  return graph.nodes.map(n => {
    const info = typeMap.get(n.type);
    return {
      id: n.id,
      type: 'workflow',
      position: n.position,
      data: {
        label: n.label,
        nodeType: n.type,
        config: n.config,
        color: info?.color ?? '#666',
        icon: info?.icon ?? '?',
        runStatus: statusMap?.[n.id],
      } satisfies WorkflowNodeData,
    };
  });
}

export function toReactFlowEdges(graph: WorkflowGraph): Edge[] {
  return graph.edges.map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    style: { stroke: '#555' },
    animated: true,
  }));
}

export function getDefaultConfig(type: string): Record<string, unknown> {
  switch (type) {
    case 'start': return { variableName: 'input' };
    case 'llm': return { systemPrompt: '', userPromptTemplate: '{{input}}' };
    case 'agent': return { agentName: '', role: '', systemPrompt: '', innerWorkflow: null };
    case 'code': return { code: 'return inputs;' };
    case 'http': return { method: 'GET', urlTemplate: '' };
    case 'condition': return { conditions: [], fallbackHandleId: '' };
    case 'aggregate': return { strategy: 'merge' };
    case 'end': return { outputTemplate: '' };
    default: return {};
  }
}
