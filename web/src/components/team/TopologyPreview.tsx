import type { Strategy, AgentDef } from './types';

interface Props {
  strategy: Strategy;
  agents: AgentDef[];
  classifierName: string;
}

export function TopologyPreview({ strategy, agents, classifierName }: Props) {
  const names = agents.map(a => a.name || '?');

  return (
    <div className="px-4 py-2 border-b border-border">
      <div className="flex items-center justify-center gap-2 flex-wrap min-h-[40px]">
        {strategy === 'sequential' &&
          names.map((n, i) => (
            <span key={i} className="contents">
              {i > 0 && <span className="text-text-dim text-xs">→</span>}
              <Node label={n} />
            </span>
          ))
        }
        {strategy === 'parallel' && (
          <>
            <div className="flex gap-1 p-1 border border-dashed border-border-focus rounded-md">
              {names.map((n, i) => <Node key={i} label={n} />)}
            </div>
            <span className="text-text-dim text-xs">→</span>
            <Node label="merge" className="border-yellow" />
          </>
        )}
        {strategy === 'router' && (
          <>
            <Node label={classifierName} className="border-cyan" />
            <span className="text-text-dim text-xs">→</span>
            <div className="flex gap-1 p-1 border border-dashed border-border-focus rounded-md">
              {names.map((n, i) => <Node key={i} label={n} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Node({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border border-border bg-surface-2 ${className}`}>
      {label}
    </span>
  );
}
