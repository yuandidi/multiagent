import { Tool, ToolContext } from '../types';
import { DefaultToolRegistry } from './registry';

export interface ToolExecutionResult {
  toolName: string;
  success: boolean;
  result?: any;
  error?: string;
  durationMs: number;
}

/**
 * 工具执行器（工厂函数 — 无内部可变状态）
 * 职责：从注册表中查找工具 → 校验参数 → 执行 → 处理超时
 */
export function createToolExecutor(registry: DefaultToolRegistry, defaultTimeoutMs: number = 30_000) {
  return {
    async execute(toolName: string, rawArgs: string, context?: ToolContext): Promise<ToolExecutionResult> {
      const startTime = Date.now();

      // 1. 查找工具
      const tool = registry.getTool(toolName);
      if (!tool) {
        return { toolName, success: false, error: `工具 "${toolName}" 未注册`, durationMs: Date.now() - startTime };
      }

      // 2. 解析 JSON 参数
      let parsedArgs: any;
      try {
        parsedArgs = JSON.parse(rawArgs);
      } catch {
        return { toolName, success: false, error: `参数 JSON 解析失败: ${rawArgs}`, durationMs: Date.now() - startTime };
      }

      // 3. Zod 校验
      const validation = tool.parameters.safeParse(parsedArgs);
      if (!validation.success) {
        return { toolName, success: false, error: `参数校验失败: ${validation.error.message}`, durationMs: Date.now() - startTime };
      }

      // 4. 带超时执行
      try {
        const result = await executeWithTimeout(tool, validation.data, context, defaultTimeoutMs);
        return { toolName, success: true, result, durationMs: Date.now() - startTime };
      } catch (error: any) {
        return { toolName, success: false, error: error.message || '工具执行时发生未知错误', durationMs: Date.now() - startTime };
      }
    },
  };
}

function executeWithTimeout(tool: Tool, args: any, context: ToolContext | undefined, timeoutMs: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`工具 "${tool.name}" 执行超时 (${timeoutMs}ms)`)), timeoutMs);
    tool.execute(args, context)
      .then(result => { clearTimeout(timer); resolve(result); })
      .catch(err => { clearTimeout(timer); reject(err); });
  });
}
