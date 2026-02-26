/**
 * 通用重试控制器
 * 可被 DAG 节点、ToolExecutor 等任何需要重试机制的模块复用
 */
export class RetryController {
  constructor(
    private maxRetries: number = 0,
    private delayMs: number = 0, // 重试间隔（0 = 立即重试）
  ) {}

  /**
   * 以重试策略执行一个异步操作
   * @param fn 要执行的异步函数
   * @param onRetry 每次重试时的回调（可选）
   * @returns { result, attempts } 成功时返回结果和尝试次数
   */
  async execute<T>(
    fn: () => Promise<T>,
    onRetry?: (attempt: number, error: Error) => void,
  ): Promise<{ result: T; attempts: number }> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await fn();
        return { result, attempts: attempt + 1 };
      } catch (error: any) {
        lastError = error;
        if (attempt < this.maxRetries) {
          onRetry?.(attempt + 1, error);
          if (this.delayMs > 0) {
            await new Promise(r => setTimeout(r, this.delayMs));
          }
        }
      }
    }

    throw lastError;
  }
}

/**
 * 超时包装器
 * 为任意 Promise 添加超时保护
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise
      .then(v => { clearTimeout(timer); resolve(v); })
      .catch(e => { clearTimeout(timer); reject(e); });
  });
}
