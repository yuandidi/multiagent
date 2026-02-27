import type { WorkflowNodeData, NodeType } from './types';

interface Props {
  nodeId: string;
  data: WorkflowNodeData;
  onUpdate: (nodeId: string, config: Record<string, unknown>) => void;
  onEnterAgent?: (nodeId: string) => void;
}

export function NodeConfigPanel({ nodeId, data, onUpdate, onEnterAgent }: Props) {
  const config = data.config;

  const set = (key: string, value: unknown) => {
    onUpdate(nodeId, { ...config, [key]: value });
  };

  return (
    <div className="p-3 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span
          className="w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-bold text-white"
          style={{ background: data.color }}
        >
          {data.icon}
        </span>
        <div>
          <div className="text-[12px] font-semibold text-text">{data.label}</div>
          <div className="text-[10px] text-text-dim uppercase">{data.nodeType}</div>
        </div>
      </div>

      <div className="border-t border-border pt-3 flex flex-col gap-2.5">
        {renderConfigFields(data.nodeType, config, set)}
        {data.nodeType === 'agent' && onEnterAgent && (
          <button
            onClick={() => onEnterAgent(nodeId)}
            className="mt-1 w-full py-2 rounded-md text-[12px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 transition-colors cursor-pointer"
          >
            Edit Inner Workflow
          </button>
        )}
      </div>
    </div>
  );
}

function renderConfigFields(
  nodeType: NodeType,
  config: Record<string, unknown>,
  set: (key: string, value: unknown) => void,
) {
  switch (nodeType) {
    case 'start':
      return <Field label="Variable Name" value={config.variableName as string || 'input'} onChange={v => set('variableName', v)} />;

    case 'llm':
      return (
        <>
          <Field label="System Prompt" value={config.systemPrompt as string || ''} onChange={v => set('systemPrompt', v)} multiline />
          <Field label="User Prompt Template" value={config.userPromptTemplate as string || '{{input}}'} onChange={v => set('userPromptTemplate', v)} multiline placeholder="Use {{varName}} for interpolation" />
          <Field label="Model" value={config.model as string || ''} onChange={v => set('model', v)} placeholder="default" />
        </>
      );

    case 'agent':
      return (
        <>
          <Field label="Agent Name" value={config.agentName as string || ''} onChange={v => set('agentName', v)} />
          <Field label="Role" value={config.role as string || ''} onChange={v => set('role', v)} />
          <Field label="System Prompt" value={config.systemPrompt as string || ''} onChange={v => set('systemPrompt', v)} multiline />
          <Field label="Model" value={config.modelName as string || ''} onChange={v => set('modelName', v)} placeholder="default" />
        </>
      );

    case 'code':
      return <Field label="Code" value={config.code as string || ''} onChange={v => set('code', v)} multiline placeholder="const result = inputs.xxx;\nreturn result;" />;

    case 'http':
      return (
        <>
          <div className="flex gap-1.5">
            <select
              value={config.method as string || 'GET'}
              onChange={e => set('method', e.target.value)}
              className="w-20 bg-surface border border-border rounded px-1.5 py-1 text-[11px] text-text"
            >
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
            </select>
            <input
              value={config.urlTemplate as string || ''}
              onChange={e => set('urlTemplate', e.target.value)}
              placeholder="https://api.example.com/{{path}}"
              className="flex-1 bg-surface border border-border rounded px-2 py-1 text-[11px] text-text focus:outline-none focus:border-accent"
            />
          </div>
          <Field label="Body Template" value={config.bodyTemplate as string || ''} onChange={v => set('bodyTemplate', v)} multiline placeholder='{"key": "{{value}}"}' />
        </>
      );

    case 'condition':
      return <p className="text-[11px] text-text-dim">Configure conditions via JSON</p>;

    case 'aggregate':
      return (
        <div>
          <div className="text-[10px] text-text-dim mb-0.5">Strategy</div>
          <select
            value={config.strategy as string || 'merge'}
            onChange={e => set('strategy', e.target.value)}
            className="w-full bg-surface border border-border rounded px-2 py-1 text-[11px] text-text"
          >
            <option value="merge">Merge (object)</option>
            <option value="array">Array</option>
            <option value="first">First</option>
          </select>
        </div>
      );

    case 'end':
      return <Field label="Output Template" value={config.outputTemplate as string || ''} onChange={v => set('outputTemplate', v)} multiline placeholder="{{input}} (optional)" />;

    default:
      return null;
  }
}

function Field({
  label, value, onChange, multiline, placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string;
}) {
  return (
    <div>
      <div className="text-[10px] text-text-dim mb-0.5">{label}</div>
      {multiline ? (
        <textarea
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full bg-surface border border-border rounded px-2 py-1.5 text-[11px] text-text font-mono resize-y min-h-[48px] focus:outline-none focus:border-accent"
        />
      ) : (
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full bg-surface border border-border rounded px-2 py-1 text-[11px] text-text focus:outline-none focus:border-accent"
        />
      )}
    </div>
  );
}
