import { useState } from 'react';
import type { WorkflowResult } from './types';

interface Props {
  result: WorkflowResult;
}

export function ResultPanel({ result }: Props) {
  const [expandedNode, setExpandedNode] = useState<string | null>(null);

  return (
    <div className="p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold">Results</div>
        <span className={`text-[10px] font-semibold ${result.success ? 'text-green-400' : 'text-red'}`}>
          {result.success ? 'SUCCESS' : 'FAILED'}
        </span>
      </div>
      <div className="text-[10px] text-text-dim">
        {(result.totalDurationMs / 1000).toFixed(1)}s
        {' · '}
        {result.nodeResults.filter(n => n.status === 'completed').length}/{result.nodeResults.length} nodes
      </div>

      <div className="border-t border-border pt-2 mt-1">
        <div className="text-[10px] text-text-dim mb-1">Final Output</div>
        <div className="bg-bg border border-border rounded p-2 text-[11px] text-text whitespace-pre-wrap max-h-[200px] overflow-y-auto">
          {typeof result.output === 'string' ? result.output : JSON.stringify(result.output, null, 2)}
        </div>
      </div>

      <div className="border-t border-border pt-2 mt-1">
        <div className="text-[10px] text-text-dim mb-1.5">Node Results</div>
        <div className="flex flex-col gap-1.5">
          {result.nodeResults.map(nr => {
            const isExpanded = expandedNode === nr.nodeId;
            const outputStr = nr.output
              ? (typeof nr.output === 'string' ? nr.output : JSON.stringify(nr.output, null, 2))
              : '';

            return (
              <div
                key={nr.nodeId}
                className="bg-bg border border-border rounded p-2 cursor-pointer hover:border-accent/50 transition-colors"
                onClick={() => setExpandedNode(isExpanded ? null : nr.nodeId)}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-[11px] font-semibold text-text">{nr.label}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] text-text-dim">{(nr.durationMs / 1000).toFixed(1)}s</span>
                    <span className={`text-[9px] font-semibold uppercase ${
                      nr.status === 'completed' ? 'text-green-400' :
                      nr.status === 'skipped' ? 'text-text-dim' : 'text-red'
                    }`}>{nr.status}</span>
                  </div>
                </div>
                {!isExpanded && outputStr && (
                  <div className="text-[10px] text-text-dim truncate mt-0.5">
                    {outputStr.slice(0, 80)}{outputStr.length > 80 ? '...' : ''}
                  </div>
                )}
                {isExpanded && outputStr && (
                  <div className="mt-1.5 bg-surface border border-border rounded p-2 text-[10px] text-text whitespace-pre-wrap max-h-[300px] overflow-y-auto">
                    {outputStr}
                  </div>
                )}
                {nr.error && <div className="mt-1 text-[10px] text-red">{nr.error}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
