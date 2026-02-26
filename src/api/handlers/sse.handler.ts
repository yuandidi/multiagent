import * as http from 'http';
import { EventBus, RuntimeEvents } from '../../event-bus';

/**
 * SSE（Server-Sent Events）处理器
 * 将 EventBus 上的事件实时推送到浏览器
 */
export function createSSEHandler(eventBus: EventBus) {
  const clients = new Set<http.ServerResponse>();

  const eventNames: (keyof RuntimeEvents)[] = [
    'agent:start', 'agent:thinking', 'agent:model_chunk', 'agent:model_reply',
    'agent:tool_call', 'agent:tool_result', 'agent:finished', 'agent:error',
  ];

  for (const eventName of eventNames) {
    const name = eventName;
    eventBus.on(name, (payload: any) => {
      broadcast(name as string, payload);
    });
  }

  function broadcast(event: string, data: any) {
    const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
      try { client.write(message); } catch { clients.delete(client); }
    }
  }

  return {
    async stream({ req, res }: { req: http.IncomingMessage; res: http.ServerResponse }): Promise<void> {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
    },
  };
}
