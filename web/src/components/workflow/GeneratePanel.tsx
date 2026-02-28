import { useState } from 'react';

interface GeneratePanelProps {
  onGenerate: (task: string) => void;
  generating: boolean;
  mode?: 'outer' | 'inner';
  agentName?: string;
  onGenerateFullWorkflow?: (task: string) => void;
  generateProgress?: string | null;
}

export function GeneratePanel({ onGenerate, generating, mode = 'outer', agentName, onGenerateFullWorkflow, generateProgress }: GeneratePanelProps) {
  const [task, setTask] = useState('');

  const handleGenerate = () => {
    if (!task.trim() || generating) return;
    onGenerate(task.trim());
  };

  const handleGenerateFull = () => {
    if (!task.trim() || generating || !onGenerateFullWorkflow) return;
    onGenerateFullWorkflow(task.trim());
  };

  const isInner = mode === 'inner';

  return (
    <div className="p-3 border-b border-border">
      <div className="flex items-center gap-1.5 mb-2">
        <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${isInner ? 'bg-amber-400' : 'bg-violet-400'}`} />
        <span className="text-[11px] font-semibold text-text">
          {isInner ? 'AI Inner Generate' : 'AI Generate'}
        </span>
      </div>
      {isInner && agentName && (
        <div className="text-[10px] text-text-dim mb-1.5">
          Generate inner workflow for <span className="text-amber-300 font-medium">{agentName}</span>
        </div>
      )}
      <textarea
        value={task}
        onChange={e => setTask(e.target.value)}
        placeholder={isInner ? 'Describe what this agent should do...' : 'Describe your task...'}
        rows={2}
        disabled={generating}
        className={`w-full bg-bg border border-border rounded px-2 py-1.5 text-[11px] text-text resize-none focus:outline-none placeholder:text-text-dim disabled:opacity-50 ${isInner ? 'focus:border-amber-400' : 'focus:border-violet-400'}`}
      />
      {generating && generateProgress && (
        <div className="mt-1.5 text-[10px] text-violet-300 truncate">{generateProgress}</div>
      )}
      <div className={`mt-2 flex gap-1.5 ${isInner ? '' : ''}`}>
        <button
          onClick={handleGenerate}
          disabled={!task.trim() || generating}
          className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer transition-colors ${
            isInner
              ? 'bg-amber-500 hover:bg-amber-600'
              : 'bg-violet-500 hover:bg-violet-600'
          }`}
        >
          {generating
            ? 'Generating...'
            : isInner
              ? 'Generate Inner'
              : 'Agents Only'
          }
        </button>
        {!isInner && onGenerateFullWorkflow && (
          <button
            onClick={handleGenerateFull}
            disabled={!task.trim() || generating}
            className="flex-1 py-1.5 rounded-md text-[11px] font-semibold text-white bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {generating ? '...' : 'Full Generate'}
          </button>
        )}
      </div>
    </div>
  );
}
