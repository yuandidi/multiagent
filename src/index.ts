import { GeminiProvider } from './model/gemini.provider';
import { Message } from './types';
import { InMemoryStore } from './memory/in-memory.store';
import * as dotenv from 'dotenv';

// 加载环境变量
dotenv.config();

async function main() {
  console.log('====== Agent Runtime 开始测试 ======');
  console.log('当前阶段：Memory Layer 结合真实的 Gemini 3 Flash 模型测试多轮对话');
  
  // 1. 实例化我们接入的真实大模型和内存记忆引擎
  const provider = new GeminiProvider();
  const memoryStore = new InMemoryStore();
  const sessionId = 'session-agent-001';

  console.log(`[Provider Info] 正在使用模型: ${provider.name}`);
  console.log(`[Memory Info] 会话 ID: ${sessionId} 创建完成\n`);

  // 2. 初始化一条系统提示词并录入记忆层
  const systemPrompt: Message = { role: 'system', content: '你是一个聪明的记忆助理，时刻关注并利用之前的对话内容回答用户的问题。回答尽量简短精炼。' };
  await memoryStore.addMessage(sessionId, systemPrompt);

  // ------------------------- 第一轮对话 -------------------------
  const userMessage1: Message = { role: 'user', content: '你好，我的名字是亚历山大。' };
  
  // 将用户的第一句话先存入记忆层
  await memoryStore.addMessage(sessionId, userMessage1);
  
  // 从记忆引擎里把至今为止的历史获取出来，送给大模型
  const chatHistory1 = await memoryStore.getMessages(sessionId);
  
  console.log(`[User 1]: ${userMessage1.content}`);
  console.log(`[System] ${provider.name} 正在思考...\n`);
  
  const response1 = await provider.generate({
    model: 'gemini-3-flash-preview',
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
  console.log(`[System] ${provider.name} 正在思考...\n`);
  
  const response2 = await provider.generate({
    model: 'gemini-3-flash-preview',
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
    console.log(` [${idx}] ID: ${msg.id.split('-')[0]}... | Role: ${msg.role.padEnd(9)} | Content: ${msg.content.substring(0, 20).replace(/\n/g, ' ')}...`);
  });

}

main().catch(console.error);
