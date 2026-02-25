import { MockProvider } from './model/mock.provider';
import { ModelRequestOptions, Message } from './model/types';
import { InMemoryStore } from './memory/in-memory.store';

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Memory Layer 内存模块集成与验证');
  
  // 1. 初始化底层的基石模块
  const provider = new MockProvider();
  provider.presetResponses = [
    '这是对用户第一句话的响应。我记住了你的名字，你叫亚历山大。',
    '刚才你说你叫亚历山大，这第二句话我已经从我的记忆中调取出来了。'
  ];
  
  // 我们实例化刚刚写好的内存记忆引擎
  const memoryStore = new InMemoryStore();
  const sessionId = 'session-agent-001';

  console.log(`[Provider Info] 正在使用模型: ${provider.name}`);
  console.log(`[Memory Info] 会话 ID: ${sessionId} 创建完成\n`);

  // 2. 初始化一条系统提示词并录入记忆层
  const systemPrompt: Message = { role: 'system', content: '你是一个聪明的记忆助理，时刻关注之前的对话内容。' };
  await memoryStore.addMessage(sessionId, systemPrompt);

  // ------------------------- 第一轮对话 -------------------------
  const userMessage1: Message = { role: 'user', content: '你好，我的名字是亚历山大。' };
  
  // 将用户的第一句话先存入记忆层
  await memoryStore.addMessage(sessionId, userMessage1);
  
  // 从记忆引擎里把至今为止的历史获取出来，送给大模型
  const chatHistory1 = await memoryStore.getMessages(sessionId);
  
  console.log(`[User 1]: ${userMessage1.content}`);
  
  const response1 = await provider.generate({
    model: 'mock-model',
    messages: chatHistory1, // 将含有系统提示词和第一句话的记忆完整传进去
  });
  
  // 模型生成的响应也必须同步持久化到记忆里，这样大模型下次才“知道”自己说过什么
  await memoryStore.addMessage(sessionId, response1.message, { tokens: response1.usage?.totalTokens });
  console.log(`[Assistant 1]: ${response1.message.content}\n`);


  // ------------------------- 第二轮对话 -------------------------
  const userMessage2: Message = { role: 'user', content: '那么，我还记得我叫什么名字吗？' };
  
  // 将用户的第二句话存入记忆层
  await memoryStore.addMessage(sessionId, userMessage2);
  
  // 此时从记忆引擎里获取出来的，应该是:
  // System Prompt + 用户1 + 模型1 + 用户2 的完整上下文！
  const chatHistory2 = await memoryStore.getMessages(sessionId);
  
  console.log(`[User 2]: ${userMessage2.content}`);
  
  const response2 = await provider.generate({
    model: 'mock-model',
    messages: chatHistory2, // 包含多轮上下文！
  });
  
  // 同样地记录进大模型的回答记忆里
  await memoryStore.addMessage(sessionId, response2.message);
  console.log(`[Assistant 2]: ${response2.message.content}\n`);


  // 3. 验证记忆引擎的持久化能力
  console.log('====== 验证持久化上下文内容 ======');
  const allSavedMessages = await memoryStore.getMessages(sessionId);
  
  console.log(`当前存储中共 ${allSavedMessages.length} 条记忆：`);
  allSavedMessages.forEach((msg, idx) => {
    // 因为这是我们自定义的 MemoryMessage 类型，所以有 id 和 createdAt 属性
    console.log(` [${idx}] ID: ${msg.id.split('-')[0]}... | Role: ${msg.role.padEnd(9)} | Content: ${msg.content.substring(0, 20)}...`);
  });

}

main().catch(console.error);
