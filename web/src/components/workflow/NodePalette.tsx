import type { NodeTypeInfo } from './types';

interface Props {
  nodeTypes: NodeTypeInfo[];
}

export function NodePalette({ nodeTypes }: Props) {
  const onDragStart = (e: React.DragEvent, nodeType: NodeTypeInfo) => {
    e.dataTransfer.setData('application/workflow-node', JSON.stringify(nodeType));
    e.dataTransfer.effectAllowed = 'move';
  };

  const groups = {
    flow: nodeTypes.filter(n => n.category === 'flow'),
    agent: nodeTypes.filter(n => n.category === 'agent'),
    process: nodeTypes.filter(n => n.category === 'process'),
  };

  return (
    <div className="p-3 flex flex-col gap-3">
      <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold">Nodes</div>
      {groups.flow.length > 0 && (
        <div>
          <div className="text-[10px] text-text-dim mb-1.5">Flow</div>
          <div className="flex flex-col gap-1">
            {groups.flow.map(n => <PaletteItem key={n.type} info={n} onDragStart={onDragStart} />)}
          </div>
        </div>
      )}
      {groups.agent.length > 0 && (
        <div>
          <div className="text-[10px] text-text-dim mb-1.5">Agent</div>
          <div className="flex flex-col gap-1">
            {groups.agent.map(n => <PaletteItem key={n.type} info={n} onDragStart={onDragStart} />)}
          </div>
        </div>
      )}
      {groups.process.length > 0 && (
        <div>
          <div className="text-[10px] text-text-dim mb-1.5">Process</div>
          <div className="flex flex-col gap-1">
            {groups.process.map(n => <PaletteItem key={n.type} info={n} onDragStart={onDragStart} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function PaletteItem({ info, onDragStart }: { info: NodeTypeInfo; onDragStart: (e: React.DragEvent, n: NodeTypeInfo) => void }) {
  return (
    <div
      draggable
      onDragStart={e => onDragStart(e, info)}
      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border bg-surface hover:bg-surface-2 cursor-grab active:cursor-grabbing transition-colors"
    >
      <span
        className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold text-white shrink-0"
        style={{ background: info.color }}
      >
        {info.icon}
      </span>
      <span className="text-[11px] font-medium text-text">{info.label}</span>
    </div>
  );
}
