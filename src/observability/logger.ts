import { LogLevel, LogEntry } from '../types';

const MAX_ENTRIES = 10_000;

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  [LogLevel.DEBUG]: 0,
  [LogLevel.INFO]: 1,
  [LogLevel.WARN]: 2,
  [LogLevel.ERROR]: 3,
};

const LEVEL_COLOR: Record<LogLevel, string> = {
  [LogLevel.DEBUG]: '\x1b[90m',  // gray
  [LogLevel.INFO]:  '\x1b[36m',  // cyan
  [LogLevel.WARN]:  '\x1b[33m',  // yellow
  [LogLevel.ERROR]: '\x1b[31m',  // red
};
const RESET = '\x1b[0m';

export interface LogContext {
  sessionId?: string;
  traceId?: string;
  [key: string]: unknown;
}

/**
 * 结构化日志引擎
 *
 * 核心能力：
 *   - 模块标签(tag) — 通过 child() 创建子 logger，日志自动携带 [Tag]
 *   - 请求级 traceId — 串联一次请求的所有日志
 *   - 环形缓冲区 — 最多保留 MAX_ENTRIES 条，防止内存泄漏
 *   - 结构化过滤 — 按 level / tag / sessionId / traceId 查询
 */
export class Logger {
  private entries: LogEntry[] = [];
  private minLevel: LogLevel;
  private tag: string | undefined;
  private parent: Logger | undefined;

  constructor(minLevel: LogLevel = LogLevel.DEBUG, tag?: string, parent?: Logger) {
    this.minLevel = minLevel;
    this.tag = tag;
    this.parent = parent;
  }

  /** 创建带模块标签的子 Logger，共享同一个 entries 存储 */
  child(tag: string): Logger {
    return new Logger(this.minLevel, tag, this.root());
  }

  debug(message: string, ctx?: LogContext): void {
    this.write(LogLevel.DEBUG, message, ctx);
  }

  info(message: string, ctx?: LogContext): void {
    this.write(LogLevel.INFO, message, ctx);
  }

  warn(message: string, ctx?: LogContext): void {
    this.write(LogLevel.WARN, message, ctx);
  }

  error(message: string, ctx?: LogContext): void {
    this.write(LogLevel.ERROR, message, ctx);
  }

  getEntries(filter?: {
    level?: LogLevel;
    tag?: string;
    sessionId?: string;
    traceId?: string;
    limit?: number;
  }): LogEntry[] {
    const store = this.root().entries;
    let results = store;

    if (filter?.level) {
      const minP = LEVEL_PRIORITY[filter.level];
      results = results.filter(e => LEVEL_PRIORITY[e.level] >= minP);
    }
    if (filter?.tag) {
      results = results.filter(e => e.tag === filter.tag);
    }
    if (filter?.sessionId) {
      results = results.filter(e => e.sessionId === filter.sessionId);
    }
    if (filter?.traceId) {
      results = results.filter(e => e.traceId === filter.traceId);
    }

    const limit = filter?.limit ?? 200;
    return results.slice(-limit);
  }

  clear(): void {
    this.root().entries = [];
  }

  // ─── internals ───

  private root(): Logger {
    return this.parent ?? this;
  }

  private write(level: LogLevel, message: string, ctx?: LogContext): void {
    if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[this.minLevel]) return;

    const { sessionId, traceId, ...data } = ctx ?? {};

    const entry: LogEntry = {
      level,
      message,
      timestamp: Date.now(),
      tag: this.tag,
      sessionId,
      traceId,
      data: Object.keys(data).length > 0 ? data as Record<string, any> : undefined,
    };

    const store = this.root().entries;
    store.push(entry);
    if (store.length > MAX_ENTRIES) {
      store.splice(0, store.length - MAX_ENTRIES);
    }

    this.print(entry);
  }

  private print(entry: LogEntry): void {
    const time = new Date(entry.timestamp).toISOString().slice(11, 23);
    const color = LEVEL_COLOR[entry.level];
    const lvl = entry.level.padEnd(5);
    const tag = entry.tag ? ` ${RESET}\x1b[90m[${entry.tag}]${RESET}` : '';
    const sid = entry.sessionId ? ` \x1b[90msid=${entry.sessionId.slice(0, 8)}${RESET}` : '';
    const tid = entry.traceId ? ` \x1b[90mtrace=${entry.traceId.slice(0, 8)}${RESET}` : '';
    const extra = entry.data ? ` ${JSON.stringify(entry.data)}` : '';

    console.log(`${color}[${time}] [${lvl}]${RESET}${tag}${sid}${tid} ${entry.message}${extra}`);
  }
}
