/**
 * 通用重试控制器（工厂函数）
 * 可被 DAG 节点、ToolExecutor 等任何需要重试机制的模块复用
 */
export function createRetryController(maxRetries: number = 0, delayMs: number = 0) {
  return {
    async execute<T>(
      fn: () => Promise<T>,
      onRetry?: (attempt: number, error: Error) => void,
    ): Promise<{ result: T; attempts: number }> {
      let lastError: Error | undefined;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const result = await fn();
          return { result, attempts: attempt + 1 };
        } catch (error: any) {
          lastError = error;
          if (attempt < maxRetries) {
            onRetry?.(attempt + 1, error);
            if (delayMs > 0) {
              await new Promise(r => setTimeout(r, delayMs));
            }
          }
        }
      }

      throw lastError;
    }
  };
}

/**
 * 超时包装器（纯工具函数）
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise
      .then(v => { clearTimeout(timer); resolve(v); })
      .catch(e => { clearTimeout(timer); reject(e); });
  });
}
