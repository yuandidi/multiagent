import type { Strategy, AgentDef } from './types';

interface Props {
  agents: AgentDef[];
  strategy: Strategy;
  onAdd: () => void;
  onRemove: (id: number) => void;
  onUpdate: (id: number, patch: Partial<AgentDef>) => void;
}

export function AgentList({ agents, strategy, onAdd, onRemove, onUpdate }: Props) {
  return (
    <div className="p-4 border-b border-border flex-1">
      <div className="flex items-center justify-between mb-2.5">
        <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold">
          {strategy === 'router' ? 'Route Agents' : 'Agents'}
        </div>
        <button onClick={onAdd} className="text-[11px] px-2.5 py-1 rounded-md border border-border bg-surface hover:bg-surface-2 transition-colors cursor-pointer">
          + Add
        </button>
      </div>
      <div className="flex flex-col gap-2">
        {agents.map(agent => (
          <AgentCard
            key={agent.id}
            agent={agent}
            showRouteKey={strategy === 'router'}
            onRemove={() => onRemove(agent.id)}
            onUpdate={(patch) => onUpdate(agent.id, patch)}
          />
        ))}
      </div>
    </div>
  );
}

function AgentCard({
  agent, showRouteKey, onRemove, onUpdate,
}: {
  agent: AgentDef;
  showRouteKey: boolean;
  onRemove: () => void;
  onUpdate: (patch: Partial<AgentDef>) => void;
}) {
  return (
    <div className="bg-surface-2 border border-border rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[13px] font-semibold">{agent.name || 'New Agent'}</span>
        <button
          onClick={onRemove}
          className="w-5 h-5 flex items-center justify-center rounded text-text-dim hover:bg-red hover:text-white transition-colors cursor-pointer text-sm"
        >
          ×
        </button>
      </div>
      {showRouteKey && (
        <>
          <Label>Route Key</Label>
          <Input value={agent.routeKey} onChange={v => onUpdate({ routeKey: v })} className="border-cyan/40" placeholder="e.g. 技术支持" />
        </>
      )}
      <Label>Name</Label>
      <Input value={agent.name} onChange={v => onUpdate({ name: v })} placeholder="agent-name" />
      <Label>Role</Label>
      <Input value={agent.role} onChange={v => onUpdate({ role: v })} placeholder="角色描述" />
      <Label>System Prompt</Label>
      <textarea
        value={agent.prompt}
        onChange={e => onUpdate({ prompt: e.target.value })}
        placeholder="系统提示词..."
        rows={2}
        className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs text-text font-[inherit] resize-y min-h-[48px] focus:outline-none focus:border-accent"
      />
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] text-text-secondary mt-2 mb-0.5">{children}</div>;
}

function Input({ value, onChange, placeholder = '', className = '' }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string;
}) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full bg-bg border border-border rounded px-2 py-1.5 text-xs text-text focus:outline-none focus:border-accent ${className}`}
    />
  );
}
