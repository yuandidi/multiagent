import { LogLevel } from './types';
import { Logger } from './observability/logger';
import { ExecutionTracer } from './observability/tracer';
import { CostAnalyzer } from './observability/cost-analyzer';

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Observability 可观测层端到端验证\n');

  // 1. 初始化可观测层三大模块
  const logger = new Logger(LogLevel.DEBUG);
  const tracer = new ExecutionTracer();
  const costAnalyzer = new CostAnalyzer();

  const sessionId = 'session-demo-001';

  // 2. 模拟一次完整的 Agent 执行，接入可观测层
  logger.info('Agent 开始执行', { userInput: '帮我算 15*7+23' }, sessionId);

  // 开始 Trace
  const traceId = tracer.startTrace(sessionId);

  // ---- Step 1: 模型推理 ----
  const thinkSpan = tracer.startSpan(traceId, 'model.generate', undefined, { model: 'gemini-3-flash-preview' });
  logger.debug('调用模型推理...', { step: 0 }, sessionId);
  await new Promise(r => setTimeout(r, 300)); // 模拟延迟

  costAnalyzer.recordTokenUsage(sessionId, 'gemini-3-flash-preview', 150, 45);
  costAnalyzer.recordStep();
  tracer.endSpan(traceId, thinkSpan, 'success', { tokens: 195 });
  logger.info('模型决定调用工具 calculator', { step: 0 }, sessionId);

  // ---- Step 2: 工具执行 ----
  const toolSpan = tracer.startSpan(traceId, 'tool.execute.calculator', thinkSpan, { expression: '15*7+23' });
  logger.debug('执行工具 calculator...', { step: 1 }, sessionId);
  await new Promise(r => setTimeout(r, 50));

  costAnalyzer.recordToolCall('calculator');
  tracer.endSpan(traceId, toolSpan, 'success', { result: 128 });
  logger.info('工具执行成功', { tool: 'calculator', result: 128, step: 1 }, sessionId);

  // ---- Step 3: 模型消化结果 ----
  const finalSpan = tracer.startSpan(traceId, 'model.generate', undefined, { model: 'gemini-3-flash-preview' });
  logger.debug('模型消化工具结果...', { step: 2 }, sessionId);
  await new Promise(r => setTimeout(r, 200));

  costAnalyzer.recordTokenUsage(sessionId, 'gemini-3-flash-preview', 250, 30);
  costAnalyzer.recordStep();
  tracer.endSpan(traceId, finalSpan, 'success', { tokens: 280 });
  logger.info('模型给出最终回答', { answer: '15×7+23=128', step: 2 }, sessionId);

  // 模拟第二个会话
  const sessionId2 = 'session-demo-002';
  costAnalyzer.recordTokenUsage(sessionId2, 'gemini-3-flash-preview', 100, 200);
  costAnalyzer.recordStep();
  costAnalyzer.recordToolCall('get_current_time');
  costAnalyzer.recordToolCall('calculator');

  // 结束 Trace
  tracer.endTrace(traceId);

  // 3. 展示可观测层的输出
  console.log('\n====== Trace 调用树 ======');
  console.log(tracer.formatTrace(traceId));

  console.log('\n====== 成本分析报告 ======');
  console.log(costAnalyzer.formatReport());

  console.log('\n====== 日志查询示例 ======');
  const infoLogs = logger.getEntries({ level: LogLevel.INFO, sessionId });
  console.log(`Session ${sessionId} 的 INFO 级别日志共 ${infoLogs.length} 条:`);
  infoLogs.forEach(e => console.log(`  ${e.message}`));

  console.log('\n====== Observability 测试完成 ======');
}

main().catch(console.error);
