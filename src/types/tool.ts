import { z } from 'zod';

export interface ToolContext {
  sessionId: string;
}

/** 工具定义。T = 参数类型（由 Zod schema 推导），R = 返回值类型 */
export interface Tool<T = unknown, R = unknown> {
  name: string;
  /** 描述给 LLM 看的工具说明，决定模型何时选用此工具 */
  description: string;
  /** Zod schema，同时用于参数校验和 JSON Schema 生成 */
  parameters: z.ZodType<T>;
  execute(args: T, context?: ToolContext): Promise<R>;
}

/** 工具注册表接口。DefaultToolRegistry 实现此接口 */
export interface ToolRegistry {
  registerTool(tool: Tool): void;
  getTool(name: string): Tool | undefined;
  getAllTools(): Tool[];
  hasTool(name: string): boolean;
}
