import * as http from 'http';
import { createApp } from './api/app';

const PORT = 3000;

async function main() {
  const { router, container } = createApp();

  // 启动时恢复向量索引
  await container.knowledgeService.warmup();

  const server = http.createServer(router.handler());

  server.listen(PORT, () => {
    console.log(`
┌─────────────────────────────────────────────┐
│         Agent Runtime HTTP Server           │
├─────────────────────────────────────────────┤
│  Dashboard:  http://localhost:${PORT}            │
│  Test Key:   test-key-001                   │
├─────────────────────────────────────────────┤
│  API:                                       │
│    GET  /api/health              健康检查    │
│    POST /api/agent/run           普通执行    │
│    POST /api/agent/stream        流式执行    │
│    GET  /api/sessions/:id/messages 会话历史  │
│    GET  /api/tools               工具列表    │
│    GET  /api/metrics             运行指标    │
│    GET  /api/logs                结构化日志  │
│    POST /api/dag/run             DAG 执行    │
│    GET  /api/events              SSE 事件流  │
└─────────────────────────────────────────────┘
`);
  });
}

main().catch(console.error);
