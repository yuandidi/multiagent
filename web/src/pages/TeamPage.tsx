import { useState, useCallback } from 'react';
import { StrategyPicker } from '../components/team/StrategyPicker';
import { AgentList } from '../components/team/AgentList';
import { ClassifierConfig } from '../components/team/ClassifierConfig';
import { RunPanel } from '../components/team/RunPanel';
import { ResultsPanel } from '../components/team/ResultsPanel';
import { TopologyPreview } from '../components/team/TopologyPreview';
import { post } from '../lib/api';
import type { AgentDef, Strategy, TeamResult, ClassifierDef } from '../components/team/types';

const DEFAULT_AGENTS: Record<Strategy, AgentDef[]> = {
  sequential: [
    { id: 1, name: 'researcher', role: '调研专家', prompt: '针对主题列出 3-5 个关键要点，每个要点一句话。', routeKey: '' },
    { id: 2, name: 'writer', role: '撰稿人', prompt: '基于调研材料撰写一段 100 字以内的科普段落。', routeKey: '' },
  ],
  parallel: [
    { id: 1, name: 'analyst-a', role: '技术视角', prompt: '从技术角度分析，50字以内。', routeKey: '' },
    { id: 2, name: 'analyst-b', role: '商业视角', prompt: '从商业角度分析，50字以内。', routeKey: '' },
  ],
  router: [
    { id: 1, name: 'tech-support', role: '技术支持', prompt: '简洁回答技术问题。', routeKey: '技术支持' },
    { id: 2, name: 'presales', role: '售前咨询', prompt: '热情介绍产品优势。', routeKey: '售前咨询' },
  ],
};

export function TeamPage() {
  const [strategy, setStrategy] = useState<Strategy>('sequential');
  const [agents, setAgents] = useState<AgentDef[]>(DEFAULT_AGENTS.sequential);
  const [classifier, setClassifier] = useState<ClassifierDef>({
    name: 'classifier', role: '意图识别',
    prompt: '根据用户消息判断应该路由到哪个专家处理。',
  });
  const [input, setInput] = useState('量子计算的基本原理是什么？');
  const [result, setResult] = useState<TeamResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idCounter, setIdCounter] = useState(3);

  const switchStrategy = useCallback((s: Strategy) => {
    setStrategy(s);
    setAgents(DEFAULT_AGENTS[s]);
    setResult(null);
    setError(null);
  }, []);

  const addAgent = useCallback(() => {
    setIdCounter(c => c + 1);
    setAgents(prev => [...prev, { id: idCounter, name: '', role: '', prompt: '', routeKey: '' }]);
  }, [idCounter]);

  const removeAgent = useCallback((id: number) => {
    setAgents(prev => prev.filter(a => a.id !== id));
  }, []);

  const updateAgent = useCallback((id: number, patch: Partial<AgentDef>) => {
    setAgents(prev => prev.map(a => a.id === id ? { ...a, ...patch } : a));
  }, []);

  const validate = useCallback((): string | null => {
    if (!input.trim()) return '请输入任务内容';
    for (const a of agents) {
      if (!a.name.trim()) return `有 Agent 缺少 name`;
      if (!a.prompt.trim()) return `Agent "${a.name}" 缺少 System Prompt`;
    }
    if (strategy === 'router') {
      const withKey = agents.filter(a => a.routeKey.trim());
      if (withKey.length === 0) return '至少需要一个 Agent 设置 Route Key';
    }
    return null;
  }, [agents, strategy, input]);

  const run = useCallback(async () => {
    const err = validate();
    if (err) { setError(err); return; }

    setRunning(true);
    setError(null);
    setResult(null);

    const agentConfigs = agents.map(a => ({
      name: a.name, role: a.role, systemPrompt: a.prompt,
    }));

    let payload: Record<string, unknown>;
    if (strategy === 'router') {
      const routes: Record<string, unknown> = {};
      agents.forEach(a => {
        const key = a.routeKey.trim() || a.name;
        routes[key] = { name: a.name, role: a.role, systemPrompt: a.prompt };
      });
      payload = {
        name: 'team-ui', input,
        strategy: {
          type: 'router',
          classifier: { name: classifier.name, role: classifier.role, systemPrompt: classifier.prompt },
          routes,
        },
      };
    } else {
      payload = {
        name: 'team-ui', input,
        strategy: { type: strategy, agents: agentConfigs, ...(strategy === 'parallel' ? { merge: 'object' } : {}) },
      };
    }

    try {
      const res = await post<TeamResult>('/api/team/run', payload);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }, [strategy, agents, classifier, input, validate]);

  return (
    <div className="flex h-full">
      {/* Left: Config */}
      <div className="w-[380px] border-r border-border flex flex-col shrink-0 overflow-y-auto">
        <StrategyPicker value={strategy} onChange={switchStrategy} />
        <TopologyPreview strategy={strategy} agents={agents} classifierName={classifier.name} />
        {strategy === 'router' && (
          <ClassifierConfig value={classifier} onChange={setClassifier} />
        )}
        <AgentList
          agents={agents}
          strategy={strategy}
          onAdd={addAgent}
          onRemove={removeAgent}
          onUpdate={updateAgent}
        />
        <RunPanel
          input={input}
          onInputChange={setInput}
          onRun={run}
          running={running}
        />
      </div>

      {/* Right: Results */}
      <div className="flex-1 overflow-hidden">
        <ResultsPanel result={result} error={error} running={running} />
      </div>
    </div>
  );
}
