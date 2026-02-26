/**
 * Agent Runtime 中所有可能触发的事件
 */
export interface RuntimeEvents {
  'agent:start':       { sessionId: string; userInput: string };
  'agent:thinking':    { sessionId: string; stepIndex: number };
  'agent:model_chunk': { sessionId: string; stepIndex: number; chunk: string };
  'agent:model_reply': { sessionId: string; stepIndex: number; content: string; tokens?: number };
  'agent:tool_call':   { sessionId: string; stepIndex: number; toolName: string; args: string };
  'agent:tool_result': { sessionId: string; stepIndex: number; toolName: string; success: boolean; result?: any; error?: string; durationMs: number };
  'agent:finished':    { sessionId: string; answer: string; totalSteps: number; totalTokens: number; durationMs: number };
  'agent:error':       { sessionId: string; error: string };
}

type EventHandler<T> = (payload: T) => void;

/**
 * 轻量级事件总线（Class — 有可变状态 listeners Map）
 * 模块之间通过事件通信，避免直接互相引用
 */
export class EventBus {
  private listeners = new Map<string, EventHandler<any>[]>();

  on<K extends keyof RuntimeEvents>(event: K, handler: EventHandler<RuntimeEvents[K]>): void {
    const handlers = this.listeners.get(event) || [];
    handlers.push(handler);
    this.listeners.set(event, handlers);
  }

  emit<K extends keyof RuntimeEvents>(event: K, payload: RuntimeEvents[K]): void {
    const handlers = this.listeners.get(event) || [];
    for (const handler of handlers) {
      try { handler(payload); } catch { /* 观察者不应影响主流程 */ }
    }
  }

  off<K extends keyof RuntimeEvents>(event: K, handler: EventHandler<RuntimeEvents[K]>): void {
    const handlers = this.listeners.get(event) || [];
    this.listeners.set(event, handlers.filter(h => h !== handler));
  }
}
