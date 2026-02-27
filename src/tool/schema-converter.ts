import { Tool } from '../types';

/**
 * Zod schema 字段的最小接口，避免 as any
 * Zod 的内部结构没有公开类型，这里定义我们实际访问的子集
 */
interface ZodFieldLike {
  _def?: { typeName?: string; description?: string };
  isOptional(): boolean;
}

interface ZodObjectLike {
  _def?: { typeName?: string };
  shape: Record<string, ZodFieldLike>;
}

interface OpenAIToolSchema {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

interface GeminiFunctionDeclarations {
  functionDeclarations: Array<{
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  }>;
}

/** OpenAI 风格 */
export function zodToToolSchema(tool: Tool): OpenAIToolSchema {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: zodToSimpleSchema(tool.parameters as unknown as ZodObjectLike),
    },
  };
}

/** Gemini 原生格式：多个 Tool 合并为一个 { functionDeclarations } 对象 */
export function zodToGeminiFunctionDeclarations(tools: Tool[]): GeminiFunctionDeclarations {
  return {
    functionDeclarations: tools.map(tool => ({
      name: tool.name,
      description: tool.description,
      parameters: zodToGeminiSchema(tool.parameters as unknown as ZodObjectLike),
    })),
  };
}

function zodToGeminiSchema(schema: ZodObjectLike): Record<string, unknown> {
  if (schema._def?.typeName === 'ZodObject') {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const [key, field] of Object.entries(schema.shape)) {
      properties[key] = {
        type: getGeminiType(field),
        description: field._def?.description || '',
      };
      if (!field.isOptional()) {
        required.push(key);
      }
    }

    return { type: 'OBJECT', properties, required };
  }
  return { type: 'OBJECT', properties: {} };
}

function zodToSimpleSchema(schema: ZodObjectLike): Record<string, unknown> {
  if (schema._def?.typeName === 'ZodObject') {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const [key, field] of Object.entries(schema.shape)) {
      properties[key] = {
        type: getZodPrimitiveType(field),
        description: field._def?.description || '',
      };
      if (!field.isOptional()) {
        required.push(key);
      }
    }

    return { type: 'object', properties, required };
  }
  return { type: 'object', properties: {} };
}

function getZodPrimitiveType(field: ZodFieldLike): string {
  const typeMap: Record<string, string> = {
    ZodString: 'string', ZodNumber: 'number', ZodBoolean: 'boolean', ZodArray: 'array',
  };
  return typeMap[field._def?.typeName ?? ''] || 'string';
}

function getGeminiType(field: ZodFieldLike): string {
  const typeMap: Record<string, string> = {
    ZodString: 'STRING', ZodNumber: 'NUMBER', ZodBoolean: 'BOOLEAN', ZodArray: 'ARRAY',
  };
  return typeMap[field._def?.typeName ?? ''] || 'STRING';
}
