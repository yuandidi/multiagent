import { GoogleGenAI } from '@google/genai';
import { EmbeddingProvider } from '../types';
import { Logger } from '../observability/logger';

const BATCH_LIMIT = 100;

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  public readonly name = 'gemini';
  public readonly dimension: number;
  private ai: GoogleGenAI;
  private model: string;
  private log: Logger;

  constructor(options?: { apiKey?: string; model?: string; dimension?: number; logger?: Logger }) {
    const key = options?.apiKey || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('缺少 GEMINI_API_KEY');
    this.ai = new GoogleGenAI({ apiKey: key });
    this.model = options?.model || 'gemini-embedding-001';
    this.dimension = options?.dimension || 768;
    this.log = options?.logger?.child('Embedding') ?? new Logger().child('Embedding');
  }

  async embed(text: string): Promise<number[]> {
    const start = Date.now();
    try {
      const response = await this.ai.models.embedContent({
        model: this.model,
        contents: text,
        config: { outputDimensionality: this.dimension },
      });

      const values = response.embeddings?.[0]?.values;
      if (!values) throw new Error('Empty embedding response');

      this.log.debug('Single text embedded', {
        charCount: text.length,
        dimension: values.length,
        durationMs: Date.now() - start,
      });

      return values;
    } catch (err) {
      this.log.error('embed() failed', {
        error: err instanceof Error ? err.message : String(err),
        durationMs: Date.now() - start,
      });
      throw err;
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const results: number[][] = [];

    for (let i = 0; i < texts.length; i += BATCH_LIMIT) {
      const batch = texts.slice(i, i + BATCH_LIMIT);
      const start = Date.now();

      try {
        const batchResults = await Promise.all(
          batch.map(text =>
            this.ai.models.embedContent({
              model: this.model,
              contents: text,
              config: { outputDimensionality: this.dimension },
            })
          )
        );

        for (const resp of batchResults) {
          const values = resp.embeddings?.[0]?.values;
          if (!values) throw new Error('Empty embedding in batch');
          results.push(values);
        }

        this.log.info('Batch embedded', {
          batchSize: batch.length,
          dimension: this.dimension,
          durationMs: Date.now() - start,
        });
      } catch (err) {
        this.log.error('embedBatch() failed', {
          batchSize: batch.length,
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
    }

    return results;
  }
}
