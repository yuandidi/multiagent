/**
 * Multi-Agent Team 端到端测试
 *
 * 测试场景：内容生产流水线（Sequential）
 *   调研员 → 撰稿人
 *
 * 运行: npx ts-node src/scripts/test-team.ts
 */

const API = 'http://localhost:3000';

async function testSequentialTeam() {
  console.log('\n🔗 测试 Sequential 策略: 调研员 → 撰稿人\n');

  const response = await fetch(`${API}/api/team/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'content-pipeline',
      strategy: {
        type: 'sequential',
        agents: [
          {
            name: 'researcher',
            role: '调研专家',
            systemPrompt: '你是一个调研专家。针对给定主题，列出 3-5 个关键要点，每个要点一句话概括。保持简洁。',
          },
          {
            name: 'writer',
            role: '内容撰写',
            systemPrompt: '你是一个内容撰写专家。基于调研材料，撰写一段 100 字以内的简短科普段落。语言通俗易懂。',
          },
        ],
      },
      input: '量子计算的基本原理',
    }),
  });

  const result = await response.json();

  console.log('=== 执行结果 ===');
  console.log(`成功: ${result.success}`);
  console.log(`策略: ${result.strategy}`);
  console.log(`总耗时: ${result.totalDurationMs}ms`);
  console.log(`总 Token: ${result.totalTokens}`);

  console.log('\n=== Agent 轨迹 ===');
  for (const trace of result.agentTraces || []) {
    console.log(`\n[${trace.role}] ${trace.agentName} (${trace.status})`);
    console.log(`  Token: ${trace.tokens} | 耗时: ${trace.durationMs}ms`);
    console.log(`  输出: ${trace.output?.slice(0, 200)}...`);
  }

  console.log('\n=== 最终输出 ===');
  console.log(result.output?.slice(0, 500));
}

async function testParallelTeam() {
  console.log('\n\n⚡ 测试 Parallel 策略: 中文摘要 + 英文摘要 并行\n');

  const response = await fetch(`${API}/api/team/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'parallel-summary',
      strategy: {
        type: 'parallel',
        merge: 'object',
        agents: [
          {
            name: 'cn-summarizer',
            role: '中文摘要',
            systemPrompt: '用中文写一句话摘要，不超过 50 字。',
          },
          {
            name: 'en-summarizer',
            role: 'English Summary',
            systemPrompt: 'Write a one-sentence summary in English, under 30 words.',
          },
        ],
      },
      input: '人工智能正在改变软件开发的方式，从代码补全到自动化测试，AI 工具已经成为开发者的日常助手。',
    }),
  });

  const result = await response.json();

  console.log('=== 执行结果 ===');
  console.log(`成功: ${result.success}`);
  console.log(`总耗时: ${result.totalDurationMs}ms`);
  console.log(`总 Token: ${result.totalTokens}`);

  console.log('\n=== 最终输出 ===');
  console.log(result.output);
}

async function testRouterTeam() {
  console.log('\n\n🔀 测试 Router 策略: 意图分类 → 专家路由\n');

  const response = await fetch(`${API}/api/team/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'customer-service',
      strategy: {
        type: 'router',
        classifier: {
          name: 'classifier',
          role: '意图识别',
          systemPrompt: '你是一个客服意图分类器。根据用户消息判断应该路由到哪个专家。',
        },
        routes: {
          '技术支持': {
            name: 'tech-support',
            role: '技术支持专家',
            systemPrompt: '你是技术支持专家。简洁地回答技术问题，不超过 100 字。',
          },
          '售前咨询': {
            name: 'presales',
            role: '售前咨询专家',
            systemPrompt: '你是售前咨询专家。热情地介绍产品优势，不超过 100 字。',
          },
        },
      },
      input: '你们的 API 支持 WebSocket 吗？延迟大概多少？',
    }),
  });

  const result = await response.json();

  console.log('=== 执行结果 ===');
  console.log(`成功: ${result.success}`);
  console.log(`路由决策: ${JSON.stringify(result.routeDecision)}`);
  console.log(`总耗时: ${result.totalDurationMs}ms`);
  console.log(`总 Token: ${result.totalTokens}`);

  console.log('\n=== Agent 轨迹 ===');
  for (const trace of result.agentTraces || []) {
    console.log(`\n[${trace.role}] ${trace.agentName} (${trace.status})`);
    console.log(`  输出: ${trace.output?.slice(0, 200)}`);
  }

  console.log('\n=== 最终输出 ===');
  console.log(result.output?.slice(0, 500));
}

async function main() {
  try {
    await testSequentialTeam();
    await testParallelTeam();
    await testRouterTeam();
    console.log('\n\n✅ 所有测试完成');
  } catch (err) {
    console.error('❌ 测试失败:', err);
  }
}

main();
