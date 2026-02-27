import { useState, useCallback, useRef } from 'react';
import type { Node } from '@xyflow/react';
import { WorkflowCanvas, toReactFlowNodes, toReactFlowEdges, type CanvasApi } from '../components/workflow/WorkflowCanvas';
import { NodePalette } from '../components/workflow/NodePalette';
import { NodeConfigPanel } from '../components/workflow/NodeConfigPanel';
import { post } from '../lib/api';
import {
  OUTER_NODE_TYPES,
  INNER_NODE_TYPES,
  type WorkflowNodeData,
  type WorkflowGraph,
  type WorkflowResult,
  type NodeTypeInfo,
} from '../components/workflow/types';

interface EditingAgent {
  nodeId: string;
  agentName: string;
  innerGraph: WorkflowGraph;
}

const DEFAULT_OUTER: WorkflowGraph = {
  nodes: [
    { id: 'start', type: 'start', position: { x: 50, y: 200 }, label: 'Start', config: { variableName: 'input' } },
    { id: 'agent1', type: 'agent', position: { x: 300, y: 150 }, label: 'Researcher', config: { agentName: 'Researcher', role: '调研专家', systemPrompt: '针对给定主题列出关键要点。' } },
    { id: 'agent2', type: 'agent', position: { x: 300, y: 300 }, label: 'Analyst', config: { agentName: 'Analyst', role: '分析师', systemPrompt: '从商业视角分析。' } },
    { id: 'end', type: 'end', position: { x: 600, y: 220 }, label: 'End', config: { outputTemplate: '' } },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'agent1' },
    { id: 'e2', source: 'start', target: 'agent2' },
    { id: 'e3', source: 'agent1', target: 'end' },
    { id: 'e4', source: 'agent2', target: 'end' },
  ],
};

const ALL_TYPES = [...OUTER_NODE_TYPES, ...INNER_NODE_TYPES].reduce((acc, t) => {
  if (!acc.find(x => x.type === t.type)) acc.push(t);
  return acc;
}, [] as NodeTypeInfo[]);

export function WorkflowPage() {
  const [outerGraph, setOuterGraph] = useState<WorkflowGraph>(DEFAULT_OUTER);
  const [editingAgent, setEditingAgent] = useState<EditingAgent | null>(null);
  const [selectedNode, setSelectedNode] = useState<{ id: string; data: WorkflowNodeData } | null>(null);
  const [input, setInput] = useState('量子计算的基本原理');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<WorkflowResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canvasApiRef = useRef<CanvasApi | null>(null);

  const onSelectNode = useCallback((id: string | null, data: WorkflowNodeData | null) => {
    setSelectedNode(id && data ? { id, data } : null);
  }, []);

  const onUpdateNodeConfig = useCallback((nodeId: string, config: Record<string, unknown>) => {
    canvasApiRef.current?.updateNodeConfig(nodeId, config);
    setSelectedNode(prev => prev?.id === nodeId ? { ...prev, data: { ...prev.data, config } } : prev);

    if (editingAgent) {
      setEditingAgent(prev => {
        if (!prev) return null;
        const graph = canvasApiRef.current?.getGraph();
        return graph ? { ...prev, innerGraph: graph } : prev;
      });
    }
  }, [editingAgent]);

  const enterAgent = useCallback((nodeId: string) => {
    const graph = canvasApiRef.current?.getGraph();
    if (graph) setOuterGraph(graph);

    const node = graph?.nodes.find(n => n.id === nodeId);
    if (!node) return;

    const config = node.config as Record<string, unknown>;
    const existing = config.innerWorkflow as WorkflowGraph | null;

    setEditingAgent({
      nodeId,
      agentName: (config.agentName as string) || node.label,
      innerGraph: existing || {
        nodes: [
          { id: 'inner_start', type: 'start', position: { x: 50, y: 200 }, label: 'Start', config: { variableName: 'input' } },
          { id: 'inner_end', type: 'end', position: { x: 500, y: 200 }, label: 'End', config: { outputTemplate: '' } },
        ],
        edges: [],
      },
    });
    setSelectedNode(null);
  }, []);

  const exitAgent = useCallback(() => {
    if (!editingAgent) return;

    const innerGraph = canvasApiRef.current?.getGraph() ?? editingAgent.innerGraph;

    setOuterGraph(prev => ({
      ...prev,
      nodes: prev.nodes.map(n => {
        if (n.id !== editingAgent.nodeId) return n;
        return { ...n, config: { ...n.config, innerWorkflow: innerGraph } };
      }),
    }));
    setEditingAgent(null);
    setSelectedNode(null);
  }, [editingAgent]);

  const run = useCallback(async () => {
    const currentGraph = editingAgent ? outerGraph : (canvasApiRef.current?.getGraph() ?? outerGraph);
    if (!input.trim()) { setError('请输入内容'); return; }

    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const res = await post<WorkflowResult>('/api/workflow/run', { graph: currentGraph, input });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }, [input, outerGraph, editingAgent]);

  const isInner = !!editingAgent;
  const currentGraph = isInner ? editingAgent.innerGraph : outerGraph;
  const currentTypes = isInner ? INNER_NODE_TYPES : OUTER_NODE_TYPES;
  const rfNodes = toReactFlowNodes(currentGraph, ALL_TYPES);
  const rfEdges = toReactFlowEdges(currentGraph);

  return (
    <div className="flex h-full">
      {/* Left sidebar */}
      <div className="w-[180px] border-r border-border flex flex-col shrink-0 bg-surface overflow-y-auto">
        {/* Breadcrumb */}
        <div className="px-3 py-2 border-b border-border">
          <div className="flex items-center gap-1 text-[11px]">
            <button
              onClick={isInner ? exitAgent : undefined}
              className={`font-semibold ${isInner ? 'text-accent cursor-pointer hover:underline' : 'text-text'}`}
            >
              Workflow
            </button>
            {isInner && (
              <>
                <span className="text-text-dim">/</span>
                <span className="text-text font-semibold truncate">{editingAgent.agentName}</span>
              </>
            )}
          </div>
        </div>

        <NodePalette nodeTypes={currentTypes} />

        {/* Run panel */}
        <div className="mt-auto p-3 border-t border-border">
          <div className="text-[10px] text-text-dim mb-1">Input</div>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            rows={3}
            className="w-full bg-bg border border-border rounded px-2 py-1.5 text-[11px] text-text resize-none focus:outline-none focus:border-accent"
          />
          <button
            onClick={run}
            disabled={running}
            className="mt-2 w-full py-1.5 rounded-md text-[12px] font-semibold bg-accent text-white hover:bg-accent/90 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {running ? 'Running...' : 'Run Workflow'}
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        <WorkflowCanvas
          key={isInner ? `inner_${editingAgent.nodeId}` : 'outer'}
          defaultNodes={rfNodes}
          defaultEdges={rfEdges}
          availableTypes={currentTypes}
          onSelectNode={onSelectNode}
          onDoubleClickAgent={isInner ? undefined : enterAgent}
          onReady={api => { canvasApiRef.current = api; }}
        />

        {isInner && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg px-4 py-1.5 text-[11px] font-semibold backdrop-blur-sm">
            Editing: {editingAgent.agentName}'s inner workflow
            <button
              onClick={exitAgent}
              className="ml-3 text-amber-400 underline cursor-pointer hover:text-amber-200"
            >
              Back
            </button>
          </div>
        )}
      </div>

      {/* Right sidebar: config or results */}
      <div className="w-[240px] border-l border-border flex flex-col shrink-0 bg-surface overflow-y-auto">
        {selectedNode ? (
          <NodeConfigPanel
            nodeId={selectedNode.id}
            data={selectedNode.data}
            onUpdate={onUpdateNodeConfig}
            onEnterAgent={isInner ? undefined : enterAgent}
          />
        ) : result ? (
          <ResultPanel result={result} />
        ) : error ? (
          <div className="p-3">
            <div className="text-[11px] text-red font-semibold mb-1">Error</div>
            <div className="text-[11px] text-red/80">{error}</div>
          </div>
        ) : (
          <div className="p-3 text-[11px] text-text-dim">
            {isInner
              ? 'Drag process nodes onto the canvas to build this agent\'s internal workflow.'
              : 'Drag agent nodes onto the canvas. Double-click an agent to edit its inner workflow.'
            }
          </div>
        )}
      </div>
    </div>
  );
}

function ResultPanel({ result }: { result: WorkflowResult }) {
  return (
    <div className="p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold">Results</div>
        <span className={`text-[10px] font-semibold ${result.success ? 'text-green-400' : 'text-red'}`}>
          {result.success ? 'SUCCESS' : 'FAILED'}
        </span>
      </div>
      <div className="text-[10px] text-text-dim">{result.totalDurationMs}ms</div>

      <div className="border-t border-border pt-2 mt-1">
        <div className="text-[10px] text-text-dim mb-1">Output</div>
        <div className="bg-bg border border-border rounded p-2 text-[11px] text-text whitespace-pre-wrap max-h-[200px] overflow-y-auto">
          {typeof result.output === 'string' ? result.output : JSON.stringify(result.output, null, 2)}
        </div>
      </div>

      <div className="border-t border-border pt-2 mt-1">
        <div className="text-[10px] text-text-dim mb-1.5">Node Results</div>
        <div className="flex flex-col gap-1.5">
          {result.nodeResults.map(nr => (
            <div key={nr.nodeId} className="bg-bg border border-border rounded p-2">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[11px] font-semibold text-text">{nr.label}</span>
                <span className={`text-[9px] font-semibold uppercase ${
                  nr.status === 'completed' ? 'text-green-400' :
                  nr.status === 'skipped' ? 'text-text-dim' : 'text-red'
                }`}>{nr.status}</span>
              </div>
              <div className="text-[10px] text-text-dim">{nr.nodeType} | {nr.durationMs}ms</div>
              {nr.output && (
                <div className="mt-1 text-[10px] text-text truncate">
                  {typeof nr.output === 'string' ? nr.output.slice(0, 100) : JSON.stringify(nr.output).slice(0, 100)}
                </div>
              )}
              {nr.error && <div className="mt-1 text-[10px] text-red">{nr.error}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
