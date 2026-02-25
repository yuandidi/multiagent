import { DefaultToolRegistry } from './tool/registry';
import { ToolExecutor } from './tool/executor';
import { calculatorTool, getCurrentTimeTool, randomNumberTool } from './tool/builtin-tools';

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Tool Layer 工具注册 → 参数校验 → 执行全链路\n');

  // 1. 创建工具注册表，注册内置工具
  const registry = new DefaultToolRegistry();
  registry.registerTool(calculatorTool);
  registry.registerTool(getCurrentTimeTool);
  registry.registerTool(randomNumberTool);

  console.log(`[Registry] 已注册 ${registry.getAllTools().length} 个工具:`);
  registry.getAllTools().forEach(t => console.log(`  - ${t.name}: ${t.description}`));
  console.log();

  // 2. 查看生成给大模型的 JSON Schema（这就是大模型"看到"的工具描述）
  console.log('[Schema] 发送给大模型的工具定义:');
  console.log(JSON.stringify(registry.toModelToolSchemas(), null, 2));
  console.log();

  // 3. 创建工具执行器
  const executor = new ToolExecutor(registry);

  // ---- 模拟大模型吐出的 tool_call，测试执行 ----

  // 测试 1: 正常的计算器调用
  console.log('--- 测试 1: 计算器 (正常调用) ---');
  const r1 = await executor.execute('calculator', '{"expression": "2 + 3 * 4"}');
  console.log(`  结果: ${JSON.stringify(r1)}\n`);

  // 测试 2: 获取当前时间
  console.log('--- 测试 2: 获取当前时间 ---');
  const r2 = await executor.execute('get_current_time', '{}');
  console.log(`  结果: ${JSON.stringify(r2)}\n`);

  // 测试 3: 随机数
  console.log('--- 测试 3: 随机数 ---');
  const r3 = await executor.execute('random_number', '{"min": 1, "max": 100}');
  console.log(`  结果: ${JSON.stringify(r3)}\n`);

  // 测试 4: 参数校验失败（大模型幻觉：传了错误类型的参数）
  console.log('--- 测试 4: 参数校验失败 (模拟大模型幻觉) ---');
  const r4 = await executor.execute('random_number', '{"min": "abc", "max": 100}');
  console.log(`  结果: ${JSON.stringify(r4)}\n`);

  // 测试 5: 调用不存在的工具
  console.log('--- 测试 5: 工具不存在 ---');
  const r5 = await executor.execute('send_email', '{"to": "test@test.com"}');
  console.log(`  结果: ${JSON.stringify(r5)}\n`);

  // 测试 6: 非法 JSON
  console.log('--- 测试 6: 非法 JSON 参数 ---');
  const r6 = await executor.execute('calculator', 'not a json');
  console.log(`  结果: ${JSON.stringify(r6)}\n`);

  console.log('====== Tool Layer 测试完成 ======');
}

main().catch(console.error);
