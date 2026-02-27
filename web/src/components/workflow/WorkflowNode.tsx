import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { WorkflowNodeData } from './types';

type Props = NodeProps & { data: WorkflowNodeData };

export const WorkflowNodeComponent = memo(function WorkflowNodeComponent({ data, selected }: Props) {
  const isAgent = data.nodeType === 'agent';

  return (
    <div
      className={`
        min-w-[140px] rounded-lg border-2 bg-surface shadow-md transition-all
        ${selected ? 'border-accent shadow-lg shadow-accent/20' : 'border-border'}
        ${isAgent ? 'border-dashed' : ''}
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
        {isAgent && (
          <span className="text-[10px] text-accent cursor-pointer hover:underline">edit</span>
        )}
      </div>

      {data.nodeType !== 'end' && (
        <Handle type="source" position={Position.Right} className="!w-2.5 !h-2.5 !bg-text-dim !border-surface" />
      )}
    </div>
  );
});
