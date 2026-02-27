import type { Strategy } from './types';

const STRATEGIES: { type: Strategy; icon: string; label: string; desc: string }[] = [
  { type: 'sequential', icon: '→', label: 'Sequential', desc: 'A → B → C' },
  { type: 'parallel', icon: '⇊', label: 'Parallel', desc: 'A + B + C' },
  { type: 'router', icon: '◇', label: 'Router', desc: 'Classify → ?' },
];

interface Props {
  value: Strategy;
  onChange: (s: Strategy) => void;
}

export function StrategyPicker({ value, onChange }: Props) {
  return (
    <div className="p-4 border-b border-border">
      <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold mb-2.5">
        Collaboration Strategy
      </div>
      <div className="flex gap-1">
        {STRATEGIES.map(s => (
          <button
            key={s.type}
            onClick={() => onChange(s.type)}
            className={`flex-1 py-2.5 px-2 rounded-lg border text-center transition-all cursor-pointer ${
              value === s.type
                ? 'border-accent bg-accent/8'
                : 'border-border bg-surface hover:border-border-focus'
            }`}
          >
            <div className="text-xl mb-1">{s.icon}</div>
            <div className="text-[11px] font-semibold">{s.label}</div>
            <div className="text-[10px] text-text-dim mt-0.5">{s.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
