import { useCallback, useRef, useEffect } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Node,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { WorkflowNodeComponent } from './WorkflowNode';
import { getDefaultConfig } from './graph-utils';
import type { NodeTypeInfo, WorkflowNodeData, WorkflowGraph } from './types';

const NODE_TYPES = { workflow: WorkflowNodeComponent };

interface Props {
  defaultNodes?: Node[];
  defaultEdges?: Edge[];
  availableTypes: NodeTypeInfo[];
  onSelectNode?: (nodeId: string | null, data: WorkflowNodeData | null) => void;
  onDoubleClickAgent?: (nodeId: string) => void;
  onReady?: (api: CanvasApi) => void;
}

export interface CanvasApi {
  updateNodeConfig: (nodeId: string, config: Record<string, unknown>) => void;
  getGraph: () => WorkflowGraph;
}

export function WorkflowCanvas({
  defaultNodes = [],
  defaultEdges = [],
  availableTypes,
  onSelectNode,
  onDoubleClickAgent,
  onReady,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState(defaultNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(defaultEdges);
  const apiRef = useRef<CanvasApi | null>(null);

  const toGraph = useCallback((ns: Node[], es: Edge[]): WorkflowGraph => ({
    nodes: ns.map(n => ({
      id: n.id,
      type: (n.data as WorkflowNodeData).nodeType,
      position: n.position,
      label: (n.data as WorkflowNodeData).label,
      config: (n.data as WorkflowNodeData).config,
    })),
    edges: es.map(e => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? undefined,
    })),
  }), []);

  const updateNodeConfig = useCallback((nodeId: string, config: Record<string, unknown>) => {
    setNodes(nds => nds.map(n => {
      if (n.id !== nodeId) return n;
      const d = n.data as WorkflowNodeData;
      const label = (config.agentName as string) || d.label;
      return { ...n, data: { ...d, config, label } };
    }));
  }, [setNodes]);

  const getGraph = useCallback(() => toGraph(nodes, edges), [nodes, edges, toGraph]);

  useEffect(() => {
    const api: CanvasApi = { updateNodeConfig, getGraph };
    apiRef.current = api;
    onReady?.(api);
  }, [updateNodeConfig, getGraph, onReady]);

  const onConnect = useCallback((conn: Connection) => {
    setEdges(eds => addEdge({ ...conn, id: `e_${Date.now()}`, style: { stroke: '#555' }, animated: true }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    onSelectNode?.(node.id, node.data as WorkflowNodeData);
  }, [onSelectNode]);

  const onNodeDoubleClick = useCallback((_: React.MouseEvent, node: Node) => {
    if ((node.data as WorkflowNodeData).nodeType === 'agent') {
      onDoubleClickAgent?.(node.id);
    }
  }, [onDoubleClickAgent]);

  const onPaneClick = useCallback(() => onSelectNode?.(null, null), [onSelectNode]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/workflow-node');
    if (!raw) return;
    const info: NodeTypeInfo = JSON.parse(raw);
    const bounds = wrapperRef.current?.getBoundingClientRect();
    if (!bounds) return;

    const newNode: Node = {
      id: `n_${Date.now()}`,
      type: 'workflow',
      position: { x: e.clientX - bounds.left - 70, y: e.clientY - bounds.top - 20 },
      data: {
        label: info.type === 'agent' ? 'New Agent' : info.label,
        nodeType: info.type,
        config: getDefaultConfig(info.type),
        color: info.color,
        icon: info.icon,
      } satisfies WorkflowNodeData,
    };

    setNodes(nds => [...nds, newNode]);
  }, [setNodes]);

  return (
    <div ref={wrapperRef} className="flex-1 h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onNodeDoubleClick={onNodeDoubleClick}
        onPaneClick={onPaneClick}
        onDragOver={onDragOver}
        onDrop={onDrop}
        nodeTypes={NODE_TYPES}
        fitView
        colorMode="dark"
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} size={1} color="#222" />
        <Controls className="!bg-surface !border-border !shadow-lg [&>button]:!bg-surface [&>button]:!border-border [&>button]:!fill-text-dim" />
      </ReactFlow>
    </div>
  );
}
