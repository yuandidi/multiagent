/**
 * 数据转换层 — 模板插值 + 输入扁平化
 *
 * renderTemplate: 支持 {{变量名}} 语法，从 context 中查找值
 * flattenInputs:  将嵌套的 DAG 输入扁平化为单层 key-value
 */

export function renderTemplate(template: string, context: Record<string, unknown>): string {
  return template.replace(/\{\{(\s*[\w.]+\s*)\}\}/g, (_match, path: string) => {
    const value = resolvePath(context, path.trim());
    if (value === undefined) return '';
    return typeof value === 'string' ? value : JSON.stringify(value);
  });
}

/** 将嵌套输入展开为扁平结构，支持 key.subKey 路径访问 */
export function flattenInputs(inputs: Record<string, unknown>): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(inputs)) {
    flat[key] = value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [subKey, subValue] of Object.entries(value as Record<string, unknown>)) {
        flat[`${key}.${subKey}`] = subValue;
      }
    }
  }
  return flat;
}

function resolvePath(obj: Record<string, unknown>, path: string): unknown {
  const keys = path.split('.');
  let current: unknown = obj;
  for (const key of keys) {
    if (current == null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}
