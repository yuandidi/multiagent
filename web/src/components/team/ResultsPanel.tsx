import { useState } from 'react';
import type { TeamResult, AgentTrace } from './types';

interface Props {
  result: TeamResult | null;
  error: string | null;
  running: boolean;
}

export function ResultsPanel({ result, error, running }: Props) {
  if (running) {
    return <Empty>Running team...</Empty>;
  }
  if (error) {
    return <Empty className="text-red">{error}</Empty>;
  }
  if (!result) {
    return <Empty>Configure agents on the left, then click Execute Team</Empty>;
  }

  const traces = result.agentTraces.filter(t => t.agentName !== '__merge');

  return (
    <div className="h-full overflow-y-auto p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-border">
        <div className="text-sm font-semibold">Execution Result</div>
        <div className="flex gap-2">
          <Chip className={result.success ? 'border-green text-green' : 'border-red text-red'}>
            {result.success ? 'Success' : 'Failed'}
          </Chip>
          <Chip>{result.strategy}</Chip>
          <Chip>{result.totalTokens} tokens</Chip>
          <Chip>{(result.totalDurationMs / 1000).toFixed(1)}s</Chip>
        </div>
      </div>

      {/* Route Decision */}
      {result.routeDecision && (
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-cyan/10 border border-cyan rounded-md text-xs text-cyan mb-3">
          Routed to: <strong>{result.routeDecision.selectedRoute}</strong>
        </div>
      )}

      {/* Final Output */}
      {result.output && (
        <div className="bg-surface border border-green rounded-lg p-3.5 mb-4">
          <div className="text-[11px] text-green uppercase tracking-wider font-semibold mb-2">Final Output</div>
          <div className="text-[13px] leading-7 whitespace-pre-wrap break-words">{result.output}</div>
        </div>
      )}

      {/* Agent Traces */}
      <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold mb-2 mt-4">
        Agent Traces ({traces.length})
      </div>
      {traces.map((trace, i) => (
        <TraceCard key={i} trace={trace} defaultOpen={traces.length <= 3} />
      ))}
    </div>
  );
}

function TraceCard({ trace, defaultOpen }: { trace: AgentTrace; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);

  const dotColor = trace.status === 'completed' ? 'bg-green'
    : trace.status === 'failed' ? 'bg-red' : 'bg-text-dim';

  return (
    <div className="bg-surface border border-border rounded-lg mb-3 overflow-hidden">
      <div
        className="flex items-center gap-2.5 px-3.5 py-2.5 cursor-pointer hover:bg-surface-2 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
        <span className="text-[13px] font-semibold flex-1">{trace.agentName}</span>
        <span className="text-[11px] text-text-secondary">{trace.role}</span>
        <div className="text-[11px] text-text-dim flex gap-2.5">
          <span>{trace.tokens} tok</span>
          <span>{(trace.durationMs / 1000).toFixed(1)}s</span>
          <span>{trace.status}</span>
        </div>
      </div>
      {open && (
        <div className="px-3.5 pb-3.5" onClick={e => e.stopPropagation()}>
          <TraceSection label="Input">{trace.input}</TraceSection>
          <TraceSection label="Output">{trace.output}</TraceSection>
          {trace.error && <TraceSection label="Error" className="text-red">{trace.error}</TraceSection>}
        </div>
      )}
    </div>
  );
}

function TraceSection({ label, children, className = '' }: { label: string; children: string; className?: string }) {
  return (
    <>
      <div className="text-[10px] uppercase tracking-wider text-text-dim mt-2.5 mb-1">{label}</div>
      <div className={`bg-bg border border-border rounded-md p-3 text-xs leading-relaxed whitespace-pre-wrap break-words max-h-[300px] overflow-y-auto ${className}`}>
        {children || '-'}
      </div>
    </>
  );
}

function Chip({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`text-[11px] px-2 py-0.5 rounded border border-border bg-surface-2 ${className}`}>
      {children}
    </span>
  );
}

function Empty({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex items-center justify-center h-full text-text-dim text-sm ${className}`}>
      {children}
    </div>
  );
}
