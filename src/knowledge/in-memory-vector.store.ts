import { VectorEntry, VectorStore, VectorSearchResult, VectorSearchOptions } from '../types';
import { Logger } from '../observability/logger';

/**
 * 内存向量存储 — 开发/测试用
 *
 * 使用余弦相似度做暴力搜索，生产环境替换为 pgvector / Milvus / Qdrant
 */
export class InMemoryVectorStore implements VectorStore {
  private entries = new Map<string, VectorEntry>();
  private log: Logger;

  constructor(logger?: Logger) {
    this.log = logger?.child('VectorStore') ?? new Logger().child('VectorStore');
  }

  async upsert(entries: VectorEntry[]): Promise<void> {
    for (const entry of entries) {
      this.entries.set(entry.id, entry);
    }
    this.log.info('Vectors upserted', { count: entries.length, total: this.entries.size });
  }

  async search(query: number[], options?: VectorSearchOptions): Promise<VectorSearchResult[]> {
    const topK = options?.topK ?? 5;
    const minScore = options?.minScore ?? 0.0;
    const filter = options?.filter;

    const scored: VectorSearchResult[] = [];

    for (const entry of this.entries.values()) {
      if (filter && !matchesFilter(entry.metadata, filter)) continue;

      const score = cosineSimilarity(query, entry.vector);
      if (score >= minScore) {
        scored.push({ id: entry.id, score, metadata: entry.metadata });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, topK);

    this.log.debug('Vector search completed', {
      candidateCount: this.entries.size,
      resultCount: results.length,
      topScore: results[0]?.score,
    });

    return results;
  }

  async deleteByIds(ids: string[]): Promise<void> {
    for (const id of ids) {
      this.entries.delete(id);
    }
    this.log.info('Vectors deleted by IDs', { count: ids.length });
  }

  async deleteByFilter(filter: Record<string, unknown>): Promise<void> {
    let deleted = 0;
    for (const [id, entry] of this.entries) {
      if (matchesFilter(entry.metadata, filter)) {
        this.entries.delete(id);
        deleted++;
      }
    }
    this.log.info('Vectors deleted by filter', { deleted, filter });
  }

  async count(): Promise<number> {
    return this.entries.size;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function matchesFilter(metadata: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  for (const [key, value] of Object.entries(filter)) {
    if (metadata[key] !== value) return false;
  }
  return true;
}
