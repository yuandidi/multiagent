import type { WorkflowResult } from './types';

interface Props {
  result: WorkflowResult;
}

export function ResultPanel({ result }: Props) {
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
