import { z } from 'zod';

export interface ToolContext {
  sessionId: string;
}

/**
 * 工具定义。T = 参数类型（由 Zod schema 推导），R = 返回值类型
 *
 * 默认泛型为 any：Tool 需要存入异构集合（Map/Array），
 * 而 T 同时出现在协变和逆变位置（parameters vs execute），
 * 导致 T 成为不变量，unknown 默认值会阻止 Tool<Specific> 赋值给 Tool。
 * any 作为默认值是 TypeScript 泛型的标准做法（cf. React.FC, Zod.ZodType）。
 */
export interface Tool<T = any, R = any> {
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
