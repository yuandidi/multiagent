import { LogLevel, LogEntry } from '../types';

/**
 * 结构化日志引擎
 * 所有模块通过 Logger 输出日志，而非直接 console.log
 * 方便后续接入外部日志系统（如 ELK、Datadog）
 */
export class Logger {
  private entries: LogEntry[] = [];
  private minLevel: LogLevel;

  /** 日志级别优先级 */
  private static readonly LEVEL_PRIORITY: Record<LogLevel, number> = {
    [LogLevel.DEBUG]: 0,
    [LogLevel.INFO]: 1,
    [LogLevel.WARN]: 2,
    [LogLevel.ERROR]: 3,
  };

  constructor(minLevel: LogLevel = LogLevel.DEBUG) {
    this.minLevel = minLevel;
  }

  debug(message: string, data?: Record<string, any>, sessionId?: string) {
    this.log(LogLevel.DEBUG, message, data, sessionId);
  }

  info(message: string, data?: Record<string, any>, sessionId?: string) {
    this.log(LogLevel.INFO, message, data, sessionId);
  }

  warn(message: string, data?: Record<string, any>, sessionId?: string) {
    this.log(LogLevel.WARN, message, data, sessionId);
  }

  error(message: string, data?: Record<string, any>, sessionId?: string) {
    this.log(LogLevel.ERROR, message, data, sessionId);
  }

  private log(level: LogLevel, message: string, data?: Record<string, any>, sessionId?: string) {
    if (Logger.LEVEL_PRIORITY[level] < Logger.LEVEL_PRIORITY[this.minLevel]) return;

    const entry: LogEntry = {
      level,
      message,
      timestamp: Date.now(),
      sessionId,
      data,
    };

    this.entries.push(entry);

    const time = new Date(entry.timestamp).toISOString().slice(11, 23);
    const prefix = `[${time}] [${level.padEnd(5)}]`;
    const session = sessionId ? ` (${sessionId})` : '';
    const extra = data ? ` ${JSON.stringify(data)}` : '';
    console.log(`${prefix}${session} ${message}${extra}`);
  }

  getEntries(filter?: { level?: LogLevel; sessionId?: string }): LogEntry[] {
    let results = this.entries;
    if (filter?.level) {
      results = results.filter(e => e.level === filter.level);
    }
    if (filter?.sessionId) {
      results = results.filter(e => e.sessionId === filter.sessionId);
    }
    return results;
  }

  clear() {
    this.entries = [];
  }
}
