import { z } from 'zod';

export interface ToolContext {
  sessionId: string;
}

export interface Tool<T = any, R = any> {
  name: string;
  description: string;
  parameters: z.ZodType<T>;
  execute(args: T, context?: ToolContext): Promise<R>;
}

export interface ToolRegistry {
  registerTool(tool: Tool): void;
  getTool(name: string): Tool | undefined;
  getAllTools(): Tool[];
  hasTool(name: string): boolean;
}
