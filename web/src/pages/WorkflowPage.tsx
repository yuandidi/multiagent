import { useState, useCallback, useRef } from 'react';
import { WorkflowCanvas, type CanvasApi } from '../components/workflow/WorkflowCanvas';
import { toReactFlowNodes, toReactFlowEdges } from '../components/workflow/graph-utils';
import { NodePalette } from '../components/workflow/NodePalette';
import { NodeConfigPanel } from '../components/workflow/NodeConfigPanel';
import { ResultPanel } from '../components/workflow/ResultPanel';
import { GeneratePanel } from '../components/workflow/GeneratePanel';
import { SavedWorkflowPanel } from '../components/workflow/SavedWorkflowPanel';
import { post } from '../lib/api';
import {
  OUTER_NODE_TYPES,
  INNER_NODE_TYPES,
  type WorkflowNodeData,
  type WorkflowGraph,
  type WorkflowResult,
  type NodeTypeInfo,
  type RunStatus,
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

const DEFAULT_INNER: WorkflowGraph = {
  nodes: [
    { id: 'inner_start', type: 'start', position: { x: 50, y: 200 }, label: 'Start', config: { variableName: 'input' } },
    { id: 'inner_end', type: 'end', position: { x: 500, y: 200 }, label: 'End', config: { outputTemplate: '' } },
  ],
  edges: [],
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
  const [graphVersion, setGraphVersion] = useState(0);

  const [generating, setGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState<string | null>(null);
  const [runProgress, setRunProgress] = useState<{ completed: number; total: number; latest: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [nodeStatusMap, setNodeStatusMap] = useState<Record<string, RunStatus>>({});

  const [activeWorkflowId, setActiveWorkflowId] = useState<string | null>(null);
  const [activeWorkflowName, setActiveWorkflowName] = useState<string | null>(null);

  const canvasApiRef = useRef<CanvasApi | null>(null);

  const handleLoadSaved = useCallback((id: string, name: string, graph: WorkflowGraph) => {
    setOuterGraph(graph);
    setGraphVersion(v => v + 1);
    setEditingAgent(null);
    setSelectedNode(null);
    setResult(null);
    setError(null);
    setActiveWorkflowId(id);
    setActiveWorkflowName(name);
  }, []);

  const handleGenerate = useCallback(async (task: string) => {
    setGenerating(true);
    setError(null);
    setResult(null);
    setEditingAgent(null);
    setSelectedNode(null);

    try {
      const res = await post<{ graph: WorkflowGraph }>(
        '/api/workflow/generate-agents',
        { task },
      );

      setOuterGraph(res.graph);
      setGraphVersion(v => v + 1);
      setActiveWorkflowId(null);
      setActiveWorkflowName(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  }, []);

  const handleGenerateInner = useCallback(async (taskContext: string) => {
    if (!editingAgent) return;

    const outerNode = outerGraph.nodes.find(n => n.id === editingAgent.nodeId);
    const config = outerNode?.config as Record<string, unknown> | undefined;
    const agentName = (config?.agentName as string) || editingAgent.agentName;
    const role = (config?.role as string) || '';
    const systemPrompt = (config?.systemPrompt as string) || '';

    setGenerating(true);
    setError(null);

    try {
      const res = await post<{ graph: WorkflowGraph }>(
        '/api/workflow/generate-inner',
        { agentName, role, systemPrompt, taskContext },
      );

      setEditingAgent(prev => prev ? { ...prev, innerGraph: res.graph } : null);
      setGraphVersion(v => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setGenerating(false);
    }
  }, [editingAgent, outerGraph]);

  const handleGenerateFullWorkflow = useCallback(async (task: string) => {
    setGenerating(true);
    setGenerateProgress('Generating agent topology...');
    setError(null);
    setResult(null);
    setEditingAgent(null);
    setSelectedNode(null);

    try {
      const agentRes = await post<{ graph: WorkflowGraph }>(
        '/api/workflow/generate-agents',
        { task },
      );

      setOuterGraph(agentRes.graph);
      setGraphVersion(v => v + 1);
      setActiveWorkflowId(null);
      setActiveWorkflowName(null);

      const agentNodes = agentRes.graph.nodes.filter(n => n.type === 'agent');
      let updatedGraph = agentRes.graph;

      for (let i = 0; i < agentNodes.length; i++) {
        const node = agentNodes[i];
        const config = node.config as Record<string, unknown>;
        const agentName = (config.agentName as string) || node.label;
        const role = (config.role as string) || '';
        const systemPrompt = (config.systemPrompt as string) || '';

        setGenerateProgress(`Generating inner workflow (${i + 1}/${agentNodes.length}): ${agentName}`);

        try {
          const innerRes = await post<{ graph: WorkflowGraph }>(
            '/api/workflow/generate-inner',
            { agentName, role, systemPrompt, taskContext: task },
          );

          updatedGraph = {
            ...updatedGraph,
            nodes: updatedGraph.nodes.map(n =>
              n.id === node.id
                ? { ...n, config: { ...n.config, innerWorkflow: innerRes.graph } }
                : n,
            ),
          };

          setOuterGraph(updatedGraph);
        } catch (innerErr) {
          setError(prev => {
            const msg = `${agentName}: ${innerErr instanceof Error ? innerErr.message : String(innerErr)}`;
            return prev ? `${prev}\n${msg}` : msg;
          });
        }
      }

      setGenerateProgress(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setGenerateProgress(null);
    } finally {
      setGenerating(false);
      setGenerateProgress(null);
    }
  }, []);

  const onSelectNode = useCallback((id: string | null, data: WorkflowNodeData | null) => {
    setSelectedNode(id && data ? { id, data } : null);
  }, []);

  const onCanvasGraphChange = useCallback((graph: WorkflowGraph) => {
    if (editingAgent) {
      setEditingAgent(prev => prev ? { ...prev, innerGraph: graph } : prev);
      return;
    }
    setOuterGraph(graph);
  }, [editingAgent]);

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

  const enterAgentEditMode = useCallback((nodeId: string) => {
    const graph = canvasApiRef.current?.getGraph();
    if (graph) setOuterGraph(graph);

    const node = graph?.nodes.find(n => n.id === nodeId);
    if (!node) return;

    const config = node.config as Record<string, unknown>;
    const existing = config.innerWorkflow as WorkflowGraph | null;

    setEditingAgent({
      nodeId,
      agentName: (config.agentName as string) || node.label,
      innerGraph: existing || DEFAULT_INNER,
    });
    setSelectedNode(null);
  }, []);

  const exitAgentEditMode = useCallback(() => {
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

  const cancelRun = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setRunProgress(null);
  }, []);

  const editingAgentRef = useRef(editingAgent);
  editingAgentRef.current = editingAgent;

  const runWorkflow = useCallback(async () => {
    const currentGraph = editingAgent ? outerGraph : (canvasApiRef.current?.getGraph() ?? outerGraph);
    if (!input.trim()) { setError('请输入内容'); return; }

    const abortCtrl = new AbortController();
    abortRef.current = abortCtrl;

    setRunning(true);
    setError(null);
    setResult(null);
    setRunProgress(null);
    setNodeStatusMap({});
    canvasApiRef.current?.resetAllStatus();

    const STATUS_LABEL: Record<string, RunStatus> = {
      PENDING: 'pending', RUNNING: 'running', COMPLETED: 'completed',
      FAILED: 'failed', SKIPPED: 'skipped',
    };
    let totalNodes = 0;
    let completedNodes = 0;

    try {
      const res = await fetch('/api/workflow/run-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graph: currentGraph, input }),
        signal: abortCtrl.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        let currentEvent = '';
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            const payload = line.slice(6);
            try {
              const data = JSON.parse(payload);
              if (currentEvent === 'node_status') {
                const mapped = STATUS_LABEL[data.status] || 'idle';
                const fullNodeId: string = data.nodeId;

                setNodeStatusMap(prev => ({ ...prev, [fullNodeId]: mapped }));

                const editing = editingAgentRef.current;
                if (fullNodeId.includes('::')) {
                  const sep = fullNodeId.indexOf('::');
                  const agentId = fullNodeId.slice(0, sep);
                  const innerNodeId = fullNodeId.slice(sep + 2);
                  if (editing && editing.nodeId === agentId) {
                    canvasApiRef.current?.updateNodeStatus(innerNodeId, mapped);
                  }
                } else {
                  if (!editing) {
                    canvasApiRef.current?.updateNodeStatus(fullNodeId, mapped);
                  }
                }

                if (data.status === 'PENDING') {
                  totalNodes++;
                  setRunProgress({ completed: completedNodes, total: totalNodes, latest: '' });
                } else if (data.status === 'COMPLETED' || data.status === 'FAILED' || data.status === 'SKIPPED') {
                  completedNodes++;
                  setRunProgress({ completed: completedNodes, total: totalNodes, latest: fullNodeId });
                }
              } else if (currentEvent === 'done') {
                setResult(data as WorkflowResult);
              } else if (currentEvent === 'error') {
                setError(data.error);
              }
            } catch {
              // skip malformed
            }
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setError('执行已取消');
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setRunning(false);
      setRunProgress(null);
      abortRef.current = null;
    }
  }, [input, outerGraph, editingAgent]);

  const isInner = !!editingAgent;
  const currentGraph = isInner ? editingAgent.innerGraph : outerGraph;
  const currentTypes = isInner ? INNER_NODE_TYPES : OUTER_NODE_TYPES;

  const currentViewStatusMap = (() => {
    if (!isInner) {
      const map: Record<string, RunStatus> = {};
      for (const [key, status] of Object.entries(nodeStatusMap)) {
        if (!key.includes('::')) map[key] = status;
      }
      return map;
    }
    const prefix = editingAgent!.nodeId + '::';
    const map: Record<string, RunStatus> = {};
    for (const [key, status] of Object.entries(nodeStatusMap)) {
      if (key.startsWith(prefix)) {
        map[key.slice(prefix.length)] = status;
      }
    }
    return map;
  })();

  const rfNodes = toReactFlowNodes(currentGraph, ALL_TYPES, currentViewStatusMap);
  const rfEdges = toReactFlowEdges(currentGraph);

  return (
    <div className="flex h-full">
      {/* Left sidebar: generate + palette + run */}
      <div className="w-[200px] border-r border-border flex flex-col shrink-0 bg-surface overflow-y-auto">
        <Breadcrumb isInner={isInner} agentName={editingAgent?.agentName} onBack={exitAgentEditMode} />
        {!isInner && (
          <GeneratePanel
            onGenerate={handleGenerate}
            generating={generating}
            mode="outer"
            onGenerateFullWorkflow={handleGenerateFullWorkflow}
            generateProgress={generateProgress}
          />
        )}
        {isInner && (
          <GeneratePanel
            onGenerate={handleGenerateInner}
            generating={generating}
            mode="inner"
            agentName={editingAgent?.agentName}
          />
        )}
        {!isInner && (
          <SavedWorkflowPanel
            currentGraph={canvasApiRef.current?.getGraph() ?? outerGraph}
            onLoad={handleLoadSaved}
            activeId={activeWorkflowId}
            activeName={activeWorkflowName}
            onActiveCleared={() => { setActiveWorkflowId(null); setActiveWorkflowName(null); }}
          />
        )}
        <NodePalette nodeTypes={currentTypes} />
        <RunPanel input={input} onInputChange={setInput} onRun={runWorkflow} onCancel={cancelRun} running={running} progress={runProgress} />
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        <WorkflowCanvas
          key={isInner ? `inner_${editingAgent.nodeId}_${graphVersion}` : `outer_${graphVersion}`}
          defaultNodes={rfNodes}
          defaultEdges={rfEdges}
          availableTypes={currentTypes}
          onGraphChange={onCanvasGraphChange}
          onSelectNode={onSelectNode}
          onDoubleClickAgent={isInner ? undefined : enterAgentEditMode}
          onReady={api => { canvasApiRef.current = api; }}
        />
        {isInner && <InnerBanner agentName={editingAgent.agentName} onBack={exitAgentEditMode} />}
      </div>

      {/* Right sidebar: config or results */}
      <div className="w-[240px] border-l border-border flex flex-col shrink-0 bg-surface overflow-y-auto">
        <RightPanel
          selectedNode={selectedNode}
          onUpdateConfig={onUpdateNodeConfig}
          onEnterAgent={isInner ? undefined : enterAgentEditMode}
          result={result}
          error={error}
          isInner={isInner}
        />
      </div>
    </div>
  );
}

// ─── Sub-components (presentational, single-responsibility) ───

function Breadcrumb({ isInner, agentName, onBack }: { isInner: boolean; agentName?: string; onBack: () => void }) {
  return (
    <div className="px-3 py-2 border-b border-border">
      <div className="flex items-center gap-1 text-[11px]">
        <button
          onClick={isInner ? onBack : undefined}
          className={`font-semibold ${isInner ? 'text-accent cursor-pointer hover:underline' : 'text-text'}`}
        >
          Workflow
        </button>
        {isInner && agentName && (
          <>
            <span className="text-text-dim">/</span>
            <span className="text-text font-semibold truncate">{agentName}</span>
          </>
        )}
      </div>
    </div>
  );
}

function RunPanel({ input, onInputChange, onRun, onCancel, running, progress }: {
  input: string; onInputChange: (v: string) => void; onRun: () => void; onCancel: () => void;
  running: boolean; progress: { completed: number; total: number; latest: string } | null;
}) {
  const pct = progress && progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0;

  return (
    <div className="mt-auto p-3 border-t border-border">
      <div className="text-[10px] text-text-dim mb-1">Input</div>
      <textarea
        value={input}
        onChange={e => onInputChange(e.target.value)}
        rows={3}
        disabled={running}
        className="w-full bg-bg border border-border rounded px-2 py-1.5 text-[11px] text-text resize-none focus:outline-none focus:border-accent disabled:opacity-50"
      />
      {running && progress ? (
        <div className="mt-2">
          <div className="flex items-center justify-between text-[10px] text-text-dim mb-1">
            <span>{progress.completed}/{progress.total} nodes</span>
            <span>{pct}%</span>
          </div>
          <div className="w-full h-1.5 bg-bg rounded-full overflow-hidden">
            <div
              className="h-full bg-accent rounded-full transition-all duration-500 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
          {progress.latest && (
            <div className="text-[9px] text-text-dim mt-1 truncate">
              {progress.completed < progress.total ? 'Running' : 'Done'}: {progress.latest}
            </div>
          )}
          <button
            onClick={onCancel}
            className="mt-2 w-full py-1.5 rounded-md text-[12px] font-semibold bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30 cursor-pointer transition-colors"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          onClick={onRun}
          disabled={running}
          className="mt-2 w-full py-1.5 rounded-md text-[12px] font-semibold bg-accent text-white hover:bg-accent/90 disabled:opacity-50 cursor-pointer transition-colors"
        >
          {running ? 'Starting...' : 'Run Workflow'}
        </button>
      )}
    </div>
  );
}

function InnerBanner({ agentName, onBack }: { agentName: string; onBack: () => void }) {
  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg px-4 py-1.5 text-[11px] font-semibold backdrop-blur-sm">
      Editing: {agentName}'s inner workflow
      <button onClick={onBack} className="ml-3 text-amber-400 underline cursor-pointer hover:text-amber-200">
        Back
      </button>
    </div>
  );
}

function RightPanel({ selectedNode, onUpdateConfig, onEnterAgent, result, error, isInner }: {
  selectedNode: { id: string; data: WorkflowNodeData } | null;
  onUpdateConfig: (nodeId: string, config: Record<string, unknown>) => void;
  onEnterAgent?: (nodeId: string) => void;
  result: WorkflowResult | null;
  error: string | null;
  isInner: boolean;
}) {
  if (selectedNode) {
    return (
      <NodeConfigPanel
        nodeId={selectedNode.id}
        data={selectedNode.data}
        onUpdate={onUpdateConfig}
        onEnterAgent={onEnterAgent}
      />
    );
  }
  if (result) return <ResultPanel result={result} />;
  if (error) {
    return (
      <div className="p-3">
        <div className="text-[11px] text-red font-semibold mb-1">Error</div>
        <div className="text-[11px] text-red/80">{error}</div>
      </div>
    );
  }
  return (
    <div className="p-3 text-[11px] text-text-dim">
      {isInner
        ? 'Drag process nodes onto the canvas to build this agent\'s internal workflow.'
        : 'Drag agent nodes onto the canvas. Double-click an agent to edit its inner workflow.'}
    </div>
  );
}
