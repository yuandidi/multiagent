interface Props {
  input: string;
  onInputChange: (v: string) => void;
  onRun: () => void;
  running: boolean;
}

export function RunPanel({ input, onInputChange, onRun, running }: Props) {
  return (
    <div className="p-4 border-t border-border">
      <div className="text-[11px] uppercase tracking-wider text-text-dim font-semibold mb-2.5">Run</div>
      <textarea
        value={input}
        onChange={e => onInputChange(e.target.value)}
        placeholder="输入任务内容..."
        rows={2}
        className="w-full bg-bg border border-border rounded-md px-3 py-2.5 text-[13px] text-text font-[inherit] resize-y min-h-[60px] focus:outline-none focus:border-accent"
      />
      <div className="flex items-center gap-2 mt-2.5">
        <button
          onClick={onRun}
          disabled={running || !input.trim()}
          className="px-4 py-1.5 rounded-md bg-accent border border-accent text-white text-xs font-medium transition-colors hover:bg-accent/80 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {running ? 'Executing...' : 'Execute Team'}
        </button>
      </div>
    </div>
  );
}
