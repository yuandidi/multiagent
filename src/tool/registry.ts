import { Tool, ToolRegistry as IToolRegistry } from '../types';

/**
 * 工具注册表的默认实现
 * 所有工具在 Agent 启动时注册到这里，执行器通过名称查找并调用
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
   * 这个方法会在构建模型请求时被调用
   */
  toModelToolSchemas(): any[] {
    return this.getAllTools().map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        // Zod 的 .describe() 和形状信息可以在未来用 zod-to-json-schema 转换
        // 这里我们先用一个简化版本
        parameters: this.zodToSimpleSchema(tool.parameters),
      }
    }));
  }

  /**
   * 简易的 Zod → JSON Schema 转换
   * 生产环境建议使用 zod-to-json-schema 库
   */
  private zodToSimpleSchema(schema: any): Record<string, any> {
    if (schema._def?.typeName === 'ZodObject') {
      const shape = schema.shape;
      const properties: Record<string, any> = {};
      const required: string[] = [];

      for (const [key, value] of Object.entries(shape) as any[]) {
        properties[key] = {
          type: this.getZodPrimitiveType(value),
          description: value._def?.description || '',
        };
        if (!value.isOptional()) {
          required.push(key);
        }
      }

      return { type: 'object', properties, required };
    }
    return { type: 'object', properties: {} };
  }

  private getZodPrimitiveType(schema: any): string {
    const typeName = schema._def?.typeName;
    const typeMap: Record<string, string> = {
      ZodString: 'string',
      ZodNumber: 'number',
      ZodBoolean: 'boolean',
      ZodArray: 'array',
    };
    return typeMap[typeName] || 'string';
  }
}
