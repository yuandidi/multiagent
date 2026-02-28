import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { WorkflowNodeData, RunStatus } from './types';

type Props = NodeProps & { data: WorkflowNodeData };

const STATUS_STYLES: Record<RunStatus, { border: string; glow: string; badge: string; badgeText: string }> = {
  idle:      { border: 'border-border',       glow: '',                                badge: '',              badgeText: '' },
  pending:   { border: 'border-zinc-500',     glow: '',                                badge: 'bg-zinc-500',   badgeText: 'WAIT' },
  running:   { border: 'border-blue-400',     glow: 'shadow-blue-400/30 shadow-lg',    badge: 'bg-blue-500',   badgeText: 'RUN' },
  completed: { border: 'border-green-400',    glow: 'shadow-green-400/20 shadow-md',   badge: 'bg-green-500',  badgeText: 'DONE' },
  failed:    { border: 'border-red-400',      glow: 'shadow-red-400/30 shadow-lg',     badge: 'bg-red-500',    badgeText: 'FAIL' },
  skipped:   { border: 'border-zinc-600',     glow: '',                                badge: 'bg-zinc-600',   badgeText: 'SKIP' },
};

export const WorkflowNodeComponent = memo(function WorkflowNodeComponent({ data, selected }: Props) {
  const isAgent = data.nodeType === 'agent';
  const status = data.runStatus || 'idle';
  const s = STATUS_STYLES[status];
  const isRunning = status === 'running';

  return (
    <div
      className={`
        min-w-[140px] rounded-lg border-2 bg-surface transition-all relative
        ${selected ? 'border-accent shadow-lg shadow-accent/20' : s.border}
        ${!selected ? s.glow : ''}
        ${isAgent ? 'border-dashed' : ''}
        ${isRunning ? 'animate-pulse' : ''}
      `}
    >
      {data.nodeType !== 'start' && (
        <Handle type="target" position={Position.Left} className="!w-2.5 !h-2.5 !bg-text-dim !border-surface" />
      )}

      <div className="flex items-center gap-2 px-3 py-2">
        <span
          className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold text-white shrink-0"
          style={{ background: data.color }}
        >
          {data.icon}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-[12px] font-semibold text-text truncate">{data.label}</div>
          <div className="text-[10px] text-text-dim uppercase tracking-wide">{data.nodeType}</div>
        </div>
        {isAgent && status === 'idle' && (
          <span className="text-[10px] text-accent cursor-pointer hover:underline">edit</span>
        )}
      </div>

      {/* Status badge */}
      {status !== 'idle' && (
        <div className={`absolute -top-2 -right-2 px-1.5 py-0.5 rounded text-[8px] font-bold text-white ${s.badge}`}>
          {s.badgeText}
        </div>
      )}

      {data.nodeType !== 'end' && (
        <Handle type="source" position={Position.Right} className="!w-2.5 !h-2.5 !bg-text-dim !border-surface" />
      )}
    </div>
  );
});
