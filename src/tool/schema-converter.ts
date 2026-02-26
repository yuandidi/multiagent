import { Tool } from '../types';

/**
 * 将 Tool 的 Zod 参数定义转换为大模型需要的 JSON Schema 格式（纯工具函数）
 *
 * 支持两种输出格式：
 *   - OpenAI 格式：{ type: 'function', function: { name, description, parameters } }
 *   - Gemini 格式：{ functionDeclarations: [{ name, description, parameters }] }
 */

/** OpenAI 风格（保留兼容） */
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

/** Gemini 原生格式：多个 Tool 合并为一个 { functionDeclarations } 对象 */
export function zodToGeminiFunctionDeclarations(tools: Tool[]): any {
  return {
    functionDeclarations: tools.map(tool => ({
      name: tool.name,
      description: tool.description,
      parameters: zodToGeminiSchema(tool.parameters),
    })),
  };
}

/** Gemini 的 Schema 用 TYPE 枚举大写值 */
function zodToGeminiSchema(schema: any): Record<string, any> {
  if (schema._def?.typeName === 'ZodObject') {
    const shape = schema.shape;
    const properties: Record<string, any> = {};
    const required: string[] = [];

    for (const [key, value] of Object.entries(shape) as any[]) {
      properties[key] = {
        type: getGeminiType(value),
        description: value._def?.description || '',
      };
      if (!value.isOptional()) {
        required.push(key);
      }
    }

    return { type: 'OBJECT', properties, required };
  }
  return { type: 'OBJECT', properties: {} };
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

function getGeminiType(schema: any): string {
  const typeName = schema._def?.typeName;
  const typeMap: Record<string, string> = {
    ZodString: 'STRING',
    ZodNumber: 'NUMBER',
    ZodBoolean: 'BOOLEAN',
    ZodArray: 'ARRAY',
  };
  return typeMap[typeName] || 'STRING';
}
