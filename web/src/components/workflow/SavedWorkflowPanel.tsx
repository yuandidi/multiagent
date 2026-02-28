import { useState, useEffect, useCallback } from 'react';
import { get, post, put, deleteRequest } from '../../lib/api';
import type { WorkflowGraph } from './types';

interface SavedItem {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

interface Props {
  currentGraph: WorkflowGraph;
  onLoad: (id: string, name: string, graph: WorkflowGraph) => void;
  activeId: string | null;
  activeName: string | null;
  onActiveCleared: () => void;
}

export function SavedWorkflowPanel({ currentGraph, onLoad, activeId, activeName, onActiveCleared }: Props) {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const fetchList = useCallback(async () => {
    try {
      const list = await get<SavedItem[]>('/api/workflows');
      setItems(list);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => { fetchList(); }, [fetchList]);

  const handleSaveNew = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const saved = await post<SavedItem>('/api/workflows', { name: name.trim(), graph: currentGraph });
      setName('');
      setShowSaveForm(false);
      onLoad(saved.id, saved.name, currentGraph);
      fetchList();
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async () => {
    if (!activeId) return;
    setSaving(true);
    try {
      await put(`/api/workflows/${activeId}`, { graph: currentGraph });
      fetchList();
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = async (id: string, itemName: string) => {
    setLoading(true);
    try {
      const data = await get<{ graph: WorkflowGraph }>(`/api/workflows/${id}`);
      onLoad(id, itemName, data.graph);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await deleteRequest(`/api/workflows/${id}`);
      setItems(prev => prev.filter(i => i.id !== id));
      if (activeId === id) onActiveCleared();
    } catch {
      // silent
    }
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  return (
    <div className="p-3 border-b border-border">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold text-text">Saved</span>
        {!activeId && (
          <button
            onClick={() => setShowSaveForm(!showSaveForm)}
            className="text-[10px] text-accent hover:text-accent/80 cursor-pointer font-medium"
          >
            {showSaveForm ? 'Cancel' : '+ Save new'}
          </button>
        )}
      </div>

      {/* Active workflow indicator + update button */}
      {activeId && activeName && (
        <div className="mb-2 bg-accent/10 border border-accent/20 rounded px-2 py-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[10px] text-text-dim">Editing</div>
            <button
              onClick={onActiveCleared}
              className="text-[9px] text-text-dim hover:text-text cursor-pointer"
            >
              Detach
            </button>
          </div>
          <div className="text-[11px] text-accent font-semibold truncate">{activeName}</div>
          <button
            onClick={handleUpdate}
            disabled={saving}
            className="mt-1.5 w-full py-1 rounded text-[10px] font-semibold bg-accent text-white hover:bg-accent/90 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      )}

      {/* Save new form (only when no active workflow) */}
      {showSaveForm && !activeId && (
        <div className="flex gap-1.5 mb-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Workflow name..."
            onKeyDown={e => e.key === 'Enter' && handleSaveNew()}
            className="flex-1 bg-bg border border-border rounded px-2 py-1 text-[11px] text-text focus:outline-none focus:border-accent placeholder:text-text-dim"
          />
          <button
            onClick={handleSaveNew}
            disabled={!name.trim() || saving}
            className="px-2.5 py-1 rounded text-[10px] font-semibold bg-accent text-white hover:bg-accent/90 disabled:opacity-40 cursor-pointer transition-colors"
          >
            {saving ? '...' : 'Save'}
          </button>
        </div>
      )}

      {/* Saved list */}
      {items.length === 0 ? (
        <div className="text-[10px] text-text-dim">No saved workflows yet.</div>
      ) : (
        <div className="flex flex-col gap-1 max-h-[160px] overflow-y-auto">
          {items.map(item => (
            <button
              key={item.id}
              onClick={() => handleLoad(item.id, item.name)}
              disabled={loading}
              className={`group flex items-center justify-between bg-bg border rounded px-2 py-1.5 text-left hover:border-accent/50 disabled:opacity-50 cursor-pointer transition-colors ${
                item.id === activeId ? 'border-accent/40' : 'border-border'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  {item.id === activeId && <div className="w-1 h-1 rounded-full bg-accent shrink-0" />}
                  <div className="text-[11px] text-text font-medium truncate">{item.name}</div>
                </div>
                <div className="text-[9px] text-text-dim">{formatTime(item.updatedAt)}</div>
              </div>
              <span
                onClick={e => handleDelete(item.id, e)}
                className="text-[10px] text-text-dim hover:text-red opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0 cursor-pointer"
              >
                ✕
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
