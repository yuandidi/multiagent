/**
 * SSE 流式事件的类型安全定义
 *
 * 所有通过 SSE 推送到客户端的事件都必须是 SSEEvent union 的成员。
 * AI 和编译器都能通过 event 字段精确知道 data 的结构。
 */

export interface SSEChunkEvent {
  event: 'chunk';
  data: { chunk: string; stepIndex: number };
}

export interface SSEStepEvent {
  event: 'step';
  data:
    | { type: 'thinking'; sessionId: string; stepIndex: number }
    | { type: 'tool_call'; sessionId: string; stepIndex: number; toolName: string; args: string }
    | { type: 'tool_result'; sessionId: string; stepIndex: number; toolName: string; success: boolean; result?: unknown; error?: string; durationMs: number };
}

export interface SSEConversationEvent {
  event: 'conversation';
  data: { conversationId: string; isNew: boolean };
}

export interface SSEDoneEvent {
  event: 'done';
  data: {
    conversationId?: string;
    sessionId?: string;
    answer: string;
    state: string;
    steps: number;
    tokens: number;
    durationMs: number;
  };
}

export interface SSEErrorEvent {
  event: 'error';
  data: { error: string };
}

export type SSEEvent =
  | SSEChunkEvent
  | SSEStepEvent
  | SSEConversationEvent
  | SSEDoneEvent
  | SSEErrorEvent;
