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
import type { NodeTypeInfo, WorkflowNodeData, WorkflowGraph, RunStatus } from './types';

const NODE_TYPES = { workflow: WorkflowNodeComponent };

function buildNodeSyncSignature(nodes: Node[]): string {
  return JSON.stringify(
    nodes.map(n => {
      const data = n.data as Partial<WorkflowNodeData> | undefined;
      return {
        id: n.id,
        type: n.type,
        position: n.position,
        label: data?.label,
        nodeType: data?.nodeType,
        config: data?.config,
      };
    }),
  );
}

function buildEdgeSyncSignature(edges: Edge[]): string {
  return JSON.stringify(
    edges.map(e => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      targetHandle: e.targetHandle ?? null,
    })),
  );
}

function buildGraphSyncSignature(nodes: Node[], edges: Edge[]): string {
  return `${buildNodeSyncSignature(nodes)}|${buildEdgeSyncSignature(edges)}`;
}

interface Props {
  defaultNodes?: Node[];
  defaultEdges?: Edge[];
  availableTypes: NodeTypeInfo[];
  onGraphChange?: (graph: WorkflowGraph) => void;
  onSelectNode?: (nodeId: string | null, data: WorkflowNodeData | null) => void;
  onDoubleClickAgent?: (nodeId: string) => void;
  onReady?: (api: CanvasApi) => void;
}

export interface CanvasApi {
  updateNodeConfig: (nodeId: string, config: Record<string, unknown>) => void;
  updateNodeStatus: (nodeId: string, status: RunStatus) => void;
  resetAllStatus: () => void;
  getGraph: () => WorkflowGraph;
}

export function WorkflowCanvas({
  defaultNodes = [],
  defaultEdges = [],
  onGraphChange,
  onSelectNode,
  onDoubleClickAgent,
  onReady,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState(defaultNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(defaultEdges);
  const apiRef = useRef<CanvasApi | null>(null);
  const nodePropSigRef = useRef<string>(buildNodeSyncSignature(defaultNodes));
  const edgePropSigRef = useRef<string>(buildEdgeSyncSignature(defaultEdges));
  const lastEmittedGraphSigRef = useRef<string>(buildGraphSyncSignature(defaultNodes, defaultEdges));

  const d = (n: Node) => n.data as unknown as WorkflowNodeData;

  useEffect(() => {
    const nextNodeSig = buildNodeSyncSignature(defaultNodes);
    const nextEdgeSig = buildEdgeSyncSignature(defaultEdges);
    const nextGraphSig = `${nextNodeSig}|${nextEdgeSig}`;

    if (nextNodeSig !== nodePropSigRef.current) {
      nodePropSigRef.current = nextNodeSig;
      setNodes(defaultNodes);
    }

    if (nextEdgeSig !== edgePropSigRef.current) {
      edgePropSigRef.current = nextEdgeSig;
      setEdges(defaultEdges);
    }

    // 外部受控变更不需要回传，避免父子回声更新
    lastEmittedGraphSigRef.current = nextGraphSig;
  }, [defaultNodes, defaultEdges, setNodes, setEdges]);

  const toGraph = useCallback((ns: Node[], es: Edge[]): WorkflowGraph => ({
    nodes: ns.map(n => ({
      id: n.id,
      type: d(n).nodeType,
      position: n.position,
      label: d(n).label,
      config: d(n).config,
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
      const nd = d(n);
      const label = (config.agentName as string) || nd.label;
      return { ...n, data: { ...nd, config, label } };
    }));
  }, [setNodes]);

  const updateNodeStatus = useCallback((nodeId: string, status: RunStatus) => {
    setNodes(nds => nds.map(n => {
      if (n.id !== nodeId) return n;
      return { ...n, data: { ...d(n), runStatus: status } };
    }));
  }, [setNodes]);

  const resetAllStatus = useCallback(() => {
    setNodes(nds => nds.map(n => {
      const nd = d(n);
      if (!nd.runStatus || nd.runStatus === 'idle') return n;
      return { ...n, data: { ...nd, runStatus: 'idle' as RunStatus } };
    }));
  }, [setNodes]);

  const getGraph = useCallback(() => toGraph(nodes, edges), [nodes, edges, toGraph]);

  useEffect(() => {
    if (!onGraphChange) return;
    const nextSig = buildGraphSyncSignature(nodes, edges);
    if (nextSig === lastEmittedGraphSigRef.current) return;
    lastEmittedGraphSigRef.current = nextSig;
    onGraphChange(toGraph(nodes, edges));
  }, [nodes, edges, toGraph, onGraphChange]);

  useEffect(() => {
    const api: CanvasApi = { updateNodeConfig, updateNodeStatus, resetAllStatus, getGraph };
    apiRef.current = api;
    onReady?.(api);
  }, [updateNodeConfig, updateNodeStatus, resetAllStatus, getGraph, onReady]);

  const onConnect = useCallback((conn: Connection) => {
    setEdges(eds => addEdge({ ...conn, id: `e_${Date.now()}`, style: { stroke: '#555' }, animated: true }, eds));
  }, [setEdges]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    onSelectNode?.(node.id, d(node));
  }, [onSelectNode]);

  const onNodeDoubleClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (d(node).nodeType === 'agent') onDoubleClickAgent?.(node.id);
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
