import * as http from 'http';
import { createApp } from './api/app';

const PORT = 3000;

async function main() {
  const router = createApp();

  const server = http.createServer(router.handler());

  server.listen(PORT, () => {
    console.log('╔══════════════════════════════════════════╗');
    console.log('║      Agent Runtime HTTP Server           ║');
    console.log('╠══════════════════════════════════════════╣');
    console.log(`║  地址: http://localhost:${PORT}              ║`);
    console.log('║                                          ║');
    console.log('║  API 端点:                                ║');
    console.log('║    GET  /api/health          健康检查      ║');
    console.log('║    POST /api/agent/run       执行 Agent   ║');
    console.log('║    GET  /api/sessions/:id/messages 历史   ║');
    console.log('║    GET  /api/tools           工具列表      ║');
    console.log('║                                          ║');
    console.log('║  测试 Key: test-key-001                   ║');
    console.log('╚══════════════════════════════════════════╝');
    console.log('\n用以下命令测试:\n');
    console.log('curl http://localhost:3000/api/health \\');
    console.log('  -H "Authorization: Bearer test-key-001"\n');
    console.log('curl -X POST http://localhost:3000/api/agent/run \\');
    console.log('  -H "Authorization: Bearer test-key-001" \\');
    console.log('  -H "Content-Type: application/json" \\');
    console.log('  -d \'{"sessionId":"s1","message":"帮我算 42 乘以 3"}\'\n');
  });
}

main().catch(console.error);
