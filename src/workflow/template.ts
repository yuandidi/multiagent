/**
 * 模板插值引擎
 *
 * 支持 {{变量名}} 语法，从 inputs 中查找值
 * 变量名支持点号路径访问，如 {{llm_1.content}}
 */
export function renderTemplate(template: string, context: Record<string, unknown>): string {
  return template.replace(/\{\{(\s*[\w.]+\s*)\}\}/g, (_match, path: string) => {
    const value = resolvePath(context, path.trim());
    if (value === undefined) return '';
    return typeof value === 'string' ? value : JSON.stringify(value);
  });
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
