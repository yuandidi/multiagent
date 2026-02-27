/**
 * 平台闭环验证脚本
 *
 * 使用方式：
 *   1. 先启动服务：npm run dev
 *   2. 新开终端执行：npx ts-node src/scripts/test-platform.ts
 *
 * 验证流程：
 *   注册用户 → 创建工作空间 → 创建 App → 发起对话 → 查看持久化消息
 */

const BASE = 'http://localhost:3000';

async function post(path: string, body: any, headers?: Record<string, string>) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function get(path: string, headers?: Record<string, string>) {
  const res = await fetch(`${BASE}${path}`, { headers });
  return res.json();
}

async function streamChat(appId: string, message: string, conversationId?: string) {
  const res = await fetch(`${BASE}/api/apps/${appId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, conversationId }),
  });

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let fullAnswer = '';
  let convId = conversationId;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const text = decoder.decode(value);
    const lines = text.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('event: ')) {
        const event = line.slice(7);
        const dataLine = lines[i + 1];
        if (dataLine?.startsWith('data: ')) {
          const data = JSON.parse(dataLine.slice(6));
          switch (event) {
            case 'conversation':
              convId = data.conversationId;
              console.log(`\n[新建对话] ID: ${convId}`);
              break;
            case 'chunk':
              process.stdout.write(data.chunk);
              fullAnswer += data.chunk;
              break;
            case 'step':
              console.log(`\n[${data.type}]`, JSON.stringify(data).slice(0, 100));
              break;
            case 'done':
              console.log(`\n\n[完成] tokens: ${data.tokens}, 耗时: ${data.durationMs}ms`);
              break;
            case 'error':
              console.error(`\n[错误]`, data.error);
              break;
          }
        }
      }
    }
  }

  return { conversationId: convId, answer: fullAnswer };
}

async function main() {
  console.log('========================================');
  console.log('  Agent Platform 闭环验证');
  console.log('========================================\n');

  // Step 1: 注册用户
  console.log('Step 1: 注册用户');
  const user = await post('/api/users/register', {
    email: 'test@example.com',
    name: '测试用户',
    password: '123456',
  });
  console.log('  用户:', user);

  // Step 2: 创建工作空间
  console.log('\nStep 2: 创建工作空间');
  const workspace = await post('/api/workspaces', {
    name: '我的工作空间',
    description: '测试用',
  }, { 'x-user-id': user.id });
  console.log('  工作空间:', workspace);

  // Step 3: 创建 Agent App
  console.log('\nStep 3: 创建 Agent App');
  const app = await post(`/api/workspaces/${workspace.id}/apps`, {
    name: '数学助手',
    description: '擅长数学计算的智能助手',
    systemPrompt: '你是一个数学助手。用户询问数学计算时请使用 calculator 工具。回答要简洁。',
    enabledTools: ['calculator', 'get_current_time'],
  });
  console.log('  App:', { id: app.id, name: app.name, type: app.type });

  // Step 4: 发起对话（自动创建 conversation）
  console.log('\nStep 4: 发起对话 — "请帮我计算 123 * 456"');
  const chat1 = await streamChat(app.id, '请帮我计算 123 * 456');

  // Step 5: 在同一个对话中继续（多轮对话）
  console.log('\nStep 5: 继续对话 — "那再算一下结果除以7"');
  const chat2 = await streamChat(app.id, '那再算一下结果除以7', chat1.conversationId);

  // Step 6: 验证持久化 — 查看对话消息
  console.log('\nStep 6: 验证持久化 — 从数据库读取消息');
  const messages = await get(`/api/conversations/${chat2.conversationId}/messages`);
  console.log(`  共 ${messages.length} 条消息：`);
  for (const msg of messages) {
    const preview = msg.content.length > 80 ? msg.content.slice(0, 80) + '...' : msg.content;
    console.log(`    [${msg.role}] ${preview}`);
  }

  // Step 7: 查看 App 列表
  console.log('\nStep 7: 查看工作空间中的 App 列表');
  const apps = await get(`/api/workspaces/${workspace.id}/apps`);
  console.log(`  共 ${apps.length} 个 App:`, apps.map((a: any) => a.name));

  console.log('\n========================================');
  console.log('  验证完成！平台闭环已打通');
  console.log('========================================');
}

main().catch(console.error);
