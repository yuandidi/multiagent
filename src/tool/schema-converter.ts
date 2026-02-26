import { Tool } from '../types';

/**
 * 将 Tool 的 Zod 参数定义转换为大模型需要的 JSON Schema 格式（纯工具函数）
 * 生产环境建议使用 zod-to-json-schema 库
 */
export function zodToToolSchema(tool: Tool): any {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: zodToSimpleSchema(tool.parameters),
    },
  };
}

function zodToSimpleSchema(schema: any): Record<string, any> {
  if (schema._def?.typeName === 'ZodObject') {
    const shape = schema.shape;
    const properties: Record<string, any> = {};
    const required: string[] = [];

    for (const [key, value] of Object.entries(shape) as any[]) {
      properties[key] = {
        type: getZodPrimitiveType(value),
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

function getZodPrimitiveType(schema: any): string {
  const typeName = schema._def?.typeName;
  const typeMap: Record<string, string> = {
    ZodString: 'string',
    ZodNumber: 'number',
    ZodBoolean: 'boolean',
    ZodArray: 'array',
  };
  return typeMap[typeName] || 'string';
}
