import { z } from 'zod';
import { Tool } from '../types';

/**
 * 计算器工具 — 执行基本的数学表达式
 */
export const calculatorTool: Tool<{ expression: string }, { result: number }> = {
  name: 'calculator',
  description: '计算数学表达式。适用于需要精确数学计算的场景，如加减乘除、幂运算等。',
  parameters: z.object({
    expression: z.string().describe('需要计算的数学表达式，如 "2 + 3 * 4"'),
  }),
  async execute({ expression }) {
    // 安全校验：只允许数字和基本运算符
    if (!/^[\d\s+\-*/().%^]+$/.test(expression)) {
      throw new Error(`不安全的表达式: "${expression}"`);
    }
    const sanitized = expression.replace(/\^/g, '**');
    const result = Function(`"use strict"; return (${sanitized})`)();
    return { result: Number(result) };
  },
};

/**
 * 获取当前时间工具
 */
export const getCurrentTimeTool: Tool<Record<string, never>, { datetime: string; timestamp: number }> = {
  name: 'get_current_time',
  description: '获取当前的日期和时间。当用户询问现在几点、今天日期等时间相关问题时使用。',
  parameters: z.object({}),
  async execute() {
    const now = new Date();
    return {
      datetime: now.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
      timestamp: now.getTime(),
    };
  },
};

/**
 * 随机数生成工具
 */
export const randomNumberTool: Tool<{ min: number; max: number }, { value: number }> = {
  name: 'random_number',
  description: '生成指定范围内的随机整数。',
  parameters: z.object({
    min: z.number().describe('最小值（包含）'),
    max: z.number().describe('最大值（包含）'),
  }),
  async execute({ min, max }) {
    const value = Math.floor(Math.random() * (max - min + 1)) + min;
    return { value };
  },
};
