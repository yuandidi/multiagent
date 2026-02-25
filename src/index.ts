import { MockProvider } from './model/mock.provider';
import { InMemoryStore } from './memory/in-memory.store';
import { DefaultToolRegistry } from './tool/registry';
import { ToolExecutor } from './tool/executor';
import { AgentExecutor } from './execution/agent-executor';
import { calculatorTool, getCurrentTimeTool } from './tool/builtin-tools';

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Execution Core — 完整 ReAct 循环端到端验证\n');

  // 1. 初始化所有基石模块
  const model = new MockProvider();
  const memory = new InMemoryStore();
  const registry = new DefaultToolRegistry();
  const executor = new ToolExecutor(registry);

  // 注册工具
  registry.registerTool(calculatorTool);
  registry.registerTool(getCurrentTimeTool);

  // 2. 配置 MockProvider 模拟 ReAct 行为:
  //    第一次调用: 模型决定调用计算器工具
  //    第二次调用: 模型根据工具结果生成最终回答
  model.presetToolCalls = [
    [{
      id: 'call_001',
      type: 'function',
      function: {
        name: 'calculator',
        arguments: '{"expression": "15 * 7 + 23"}',
      }
    }]
  ];
  model.presetResponses = [
    '根据计算器工具的结果，15 × 7 + 23 = 128。所以答案是 128！'
  ];

  // 3. 创建 AgentExecutor 并运行
  const agent = new AgentExecutor(model, memory, registry, executor, {
    maxSteps: 10,
    systemPrompt: '你是一个智能助手，遇到数学计算请使用 calculator 工具，不要自己算。',
  });

  console.log('[用户]: 请帮我算一下 15 乘以 7 再加 23 等于多少？\n');
  console.log('--- Agent ReAct 循环开始 ---');
  
  const result = await agent.run('session-001', '请帮我算一下 15 乘以 7 再加 23 等于多少？');

  console.log('\n--- Agent ReAct 循环结束 ---\n');

  // 4. 打印执行报告
  console.log('====== 执行报告 ======');
  console.log(`最终状态: ${result.finalState}`);
  console.log(`总步数:   ${result.totalSteps}`);
  console.log(`总 Token: ${result.totalTokens}`);
  console.log(`总耗时:   ${result.totalDurationMs}ms`);
  console.log(`\n最终回答: ${result.finalAnswer}`);

  console.log('\n--- 状态转移轨迹 ---');
  result.steps.forEach((step, i) => {
    if (step.toolCall) {
      console.log(`  Step ${i}: [${step.state}] 调用 ${step.toolCall.name}(${step.toolCall.arguments}) → ${JSON.stringify(step.toolCall.result)} (${step.durationMs}ms)`);
    } else {
      console.log(`  Step ${i}: [${step.state}] 模型回答: "${step.modelResponse?.substring(0, 40)}..." (${step.durationMs}ms)`);
    }
  });

  console.log('\n====== Execution Core 测试完成 ======');
}

main().catch(console.error);
