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
 * 工具执行器
 * 职责：从注册表中查找工具 → 校验参数 → 执行 → 处理超时和异常
 */
export class ToolExecutor {
  constructor(
    private registry: DefaultToolRegistry,
    private defaultTimeoutMs: number = 30_000, // 默认 30 秒超时
  ) {}

  /**
   * 根据工具名称和原始参数字符串执行工具
   * @param toolName 工具名称
   * @param rawArgs 大模型吐出的原始 JSON 字符串参数
   * @param context 执行上下文
   */
  async execute(toolName: string, rawArgs: string, context?: ToolContext): Promise<ToolExecutionResult> {
    const startTime = Date.now();

    // 1. 查找工具
    const tool = this.registry.getTool(toolName);
    if (!tool) {
      return {
        toolName,
        success: false,
        error: `工具 "${toolName}" 未注册`,
        durationMs: Date.now() - startTime,
      };
    }

    // 2. 解析 JSON 参数
    let parsedArgs: any;
    try {
      parsedArgs = JSON.parse(rawArgs);
    } catch {
      return {
        toolName,
        success: false,
        error: `参数 JSON 解析失败: ${rawArgs}`,
        durationMs: Date.now() - startTime,
      };
    }

    // 3. 使用 Zod 校验参数（防止大模型幻觉导致参数结构错误）
    const validation = tool.parameters.safeParse(parsedArgs);
    if (!validation.success) {
      return {
        toolName,
        success: false,
        error: `参数校验失败: ${validation.error.message}`,
        durationMs: Date.now() - startTime,
      };
    }

    // 4. 带超时保护地执行工具
    try {
      const result = await this.executeWithTimeout(tool, validation.data, context);
      return {
        toolName,
        success: true,
        result,
        durationMs: Date.now() - startTime,
      };
    } catch (error: any) {
      return {
        toolName,
        success: false,
        error: error.message || '工具执行时发生未知错误',
        durationMs: Date.now() - startTime,
      };
    }
  }

  private executeWithTimeout(tool: Tool, args: any, context?: ToolContext): Promise<any> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`工具 "${tool.name}" 执行超时 (${this.defaultTimeoutMs}ms)`));
      }, this.defaultTimeoutMs);

      tool.execute(args, context)
        .then(result => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch(err => {
          clearTimeout(timer);
          reject(err);
        });
    });
  }
}
