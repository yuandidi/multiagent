import { Tool, ToolRegistry as IToolRegistry } from '../types';
import { zodToToolSchema } from './schema-converter';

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

  /**
   * 将所有已注册工具转换为大模型所需的 JSON Schema 格式
   */
  toModelToolSchemas(): any[] {
    return this.getAllTools().map(tool => zodToToolSchema(tool));
  }
}
