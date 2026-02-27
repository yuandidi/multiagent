import { TextSplitter, TextSplitterOptions, TextChunk } from '../types';

const DEFAULT_SEPARATORS = ['\n\n', '\n', '。', '！', '？', '. ', '! ', '? ', ' ', ''];

/**
 * 递归字符文本分割器
 *
 * 策略：
 *   1. 按分隔符优先级从高到低尝试分割
 *   2. 如果某个片段超过 chunkSize，用更低优先级的分隔符继续分割
 *   3. 相邻 chunk 之间保留 chunkOverlap 个字符的重叠（保持上下文连续性）
 */
export class RecursiveTextSplitter implements TextSplitter {
  private separators: string[];

  constructor(separators?: string[]) {
    this.separators = separators ?? DEFAULT_SEPARATORS;
  }

  split(text: string, options: TextSplitterOptions): TextChunk[] {
    const { chunkSize, chunkOverlap } = options;
    if (!text || text.length === 0) return [];

    const rawChunks = this.splitRecursive(text, this.separators, chunkSize);
    return this.mergeWithOverlap(rawChunks, chunkSize, chunkOverlap);
  }

  private splitRecursive(text: string, separators: string[], chunkSize: number): string[] {
    if (text.length <= chunkSize) return [text];

    const sep = separators.find(s => s === '' || text.includes(s));
    if (sep === undefined) return [text];

    if (sep === '') {
      const chunks: string[] = [];
      for (let i = 0; i < text.length; i += chunkSize) {
        chunks.push(text.slice(i, i + chunkSize));
      }
      return chunks;
    }

    const parts = text.split(sep);
    const remainingSeps = separators.slice(separators.indexOf(sep) + 1);
    const result: string[] = [];

    let buffer = '';
    for (const part of parts) {
      const candidate = buffer ? buffer + sep + part : part;

      if (candidate.length <= chunkSize) {
        buffer = candidate;
      } else {
        if (buffer) result.push(buffer);

        if (part.length > chunkSize) {
          result.push(...this.splitRecursive(part, remainingSeps, chunkSize));
          buffer = '';
        } else {
          buffer = part;
        }
      }
    }

    if (buffer) result.push(buffer);
    return result;
  }

  private mergeWithOverlap(rawChunks: string[], chunkSize: number, overlap: number): TextChunk[] {
    if (rawChunks.length === 0) return [];

    const chunks: TextChunk[] = [];
    let charOffset = 0;

    for (let i = 0; i < rawChunks.length; i++) {
      let content = rawChunks[i].trim();
      if (!content) {
        charOffset += rawChunks[i].length;
        continue;
      }

      if (overlap > 0 && i > 0) {
        const prevContent = rawChunks[i - 1];
        const overlapText = prevContent.slice(-overlap);
        content = overlapText + content;
        if (content.length > chunkSize) {
          content = content.slice(0, chunkSize);
        }
      }

      chunks.push({
        content,
        position: charOffset,
        index: chunks.length,
      });

      charOffset += rawChunks[i].length;
    }

    return chunks;
  }
}
