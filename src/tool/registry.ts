import { Tool, ToolRegistry as IToolRegistry } from '../types';
import { zodToToolSchema, zodToGeminiFunctionDeclarations } from './schema-converter';

/**
 * 工具注册表（Class — 有可变状态 tools Map）
 * 职责单一：工具的注册和查找
 */
export class DefaultToolRegistry implements IToolRegistry {
  private tools = new Map<string, Tool>();

  registerTool(tool: Tool): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`工具名冲突: "${tool.name}" 已经注册过了`);
    }
    this.tools.set(tool.name, tool);
  }

  getTool(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  getAllTools(): Tool[] {
    return Array.from(this.tools.values());
  }

  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  /** OpenAI 风格的工具 Schema */
  toModelToolSchemas(): any[] {
    return this.getAllTools().map(tool => zodToToolSchema(tool));
  }

  /** Gemini 原生的 functionDeclarations 格式 */
  toGeminiTools(): any[] {
    return [zodToGeminiFunctionDeclarations(this.getAllTools())];
  }
}
