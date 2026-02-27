import type { ClassifierDef } from './types';

interface Props {
  value: ClassifierDef;
  onChange: (v: ClassifierDef) => void;
}

export function ClassifierConfig({ value, onChange }: Props) {
  const update = (patch: Partial<ClassifierDef>) => onChange({ ...value, ...patch });

  return (
    <div className="p-4 border-b border-border">
      <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold mb-2.5">
        Classifier Agent
      </div>
      <div className="bg-surface-2 border border-cyan/30 rounded-lg p-3">
        <Label>Name</Label>
        <input value={value.name} onChange={e => update({ name: e.target.value })} className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs text-text focus:outline-none focus:border-accent" />
        <Label>Role</Label>
        <input value={value.role} onChange={e => update({ role: e.target.value })} className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs text-text focus:outline-none focus:border-accent" />
        <Label>System Prompt</Label>
        <textarea
          value={value.prompt}
          onChange={e => update({ prompt: e.target.value })}
          rows={2}
          className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs text-text font-[inherit] resize-y min-h-[48px] focus:outline-none focus:border-accent"
        />
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] text-text-secondary mt-2 mb-0.5">{children}</div>;
}
