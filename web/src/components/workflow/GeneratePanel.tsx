import { useState } from 'react';

interface GeneratePanelProps {
  onGenerate: (task: string) => void;
  generating: boolean;
  /** 内层模式：为 agent 生成内部工作流 */
  mode?: 'outer' | 'inner';
  agentName?: string;
}

export function GeneratePanel({ onGenerate, generating, mode = 'outer', agentName }: GeneratePanelProps) {
  const [task, setTask] = useState('');

  const handleGenerate = () => {
    if (!task.trim() || generating) return;
    onGenerate(task.trim());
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
      <button
        onClick={handleGenerate}
        disabled={!task.trim() || generating}
        className={`mt-2 w-full py-1.5 rounded-md text-[11px] font-semibold text-white disabled:opacity-40 cursor-pointer transition-colors ${
          isInner
            ? 'bg-amber-500 hover:bg-amber-600'
            : 'bg-violet-500 hover:bg-violet-600'
        }`}
      >
        {generating
          ? 'Generating...'
          : isInner
            ? 'Generate Inner Workflow'
            : 'Generate Agents'
        }
      </button>
    </div>
  );
}
