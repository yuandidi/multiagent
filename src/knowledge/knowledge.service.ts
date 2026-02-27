import { prisma } from '../platform/db';
import {
  EmbeddingProvider,
  VectorStore,
  TextSplitter,
  TextSplitterOptions,
  RetrievalResult,
  RetrievalOptions,
} from '../types';
import { Logger } from '../observability/logger';

interface KnowledgeServiceDeps {
  embedding: EmbeddingProvider;
  vectorStore: VectorStore;
  textSplitter: TextSplitter;
  logger: Logger;
}

/**
 * 知识库核心服务
 *
 * 编排文档处理全流程：上传→分块→嵌入→存储
 * 以及检索流程：query→嵌入→搜索→返回上下文
 */
export function createKnowledgeService(deps: KnowledgeServiceDeps) {
  const { embedding, vectorStore, textSplitter, logger } = deps;
  const log = logger.child('Knowledge');

  return {
    // ─── Dataset CRUD ───

    async createDataset(data: {
      workspaceId: string;
      name: string;
      description?: string;
      chunkSize?: number;
      chunkOverlap?: number;
    }) {
      const dataset = await prisma.dataset.create({
        data: {
          workspaceId: data.workspaceId,
          name: data.name,
          description: data.description,
          chunkSize: data.chunkSize ?? 500,
          chunkOverlap: data.chunkOverlap ?? 50,
          embeddingModel: embedding.name,
          embeddingDimension: embedding.dimension,
        },
      });
      log.info('Dataset created', { datasetId: dataset.id, name: dataset.name });
      return dataset;
    },

    async getDataset(id: string) {
      return prisma.dataset.findUnique({ where: { id } });
    },

    async listDatasets(workspaceId: string) {
      return prisma.dataset.findMany({
        where: { workspaceId },
        orderBy: { updatedAt: 'desc' },
      });
    },

    async deleteDataset(id: string) {
      await vectorStore.deleteByFilter({ datasetId: id });
      await prisma.dataset.delete({ where: { id } });
      log.info('Dataset deleted', { datasetId: id });
    },

    // ─── Document 上传与索引 ───

    async addDocument(datasetId: string, data: { name: string; content: string; contentType?: string }) {
      const dataset = await prisma.dataset.findUnique({ where: { id: datasetId } });
      if (!dataset) throw new Error(`Dataset "${datasetId}" not found`);

      const document = await prisma.document.create({
        data: {
          datasetId,
          name: data.name,
          rawContent: data.content,
          contentType: data.contentType ?? 'text/plain',
          charCount: data.content.length,
          status: 'PENDING',
        },
      });

      log.info('Document created', {
        datasetId,
        documentId: document.id,
        name: data.name,
        charCount: data.content.length,
      });

      // 异步执行索引（不阻塞响应）
      this.indexDocument(dataset, document).catch(err => {
        log.error('Document indexing failed (async)', {
          documentId: document.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });

      return document;
    },

    async indexDocument(
      dataset: { id: string; chunkSize: number; chunkOverlap: number },
      document: { id: string; rawContent: string; name: string },
    ) {
      const start = Date.now();

      try {
        await prisma.document.update({
          where: { id: document.id },
          data: { status: 'PROCESSING' },
        });

        // 1. 分块
        const splitterOptions: TextSplitterOptions = {
          chunkSize: dataset.chunkSize,
          chunkOverlap: dataset.chunkOverlap,
        };
        const chunks = textSplitter.split(document.rawContent, splitterOptions);

        log.info('Document chunked', {
          documentId: document.id,
          chunkCount: chunks.length,
          avgChunkSize: chunks.length > 0
            ? Math.round(chunks.reduce((s, c) => s + c.content.length, 0) / chunks.length)
            : 0,
        });

        if (chunks.length === 0) {
          await prisma.document.update({
            where: { id: document.id },
            data: { status: 'COMPLETED' },
          });
          return;
        }

        // 2. 嵌入
        const texts = chunks.map(c => c.content);
        const vectors = await embedding.embedBatch(texts);

        // 3. 写入 DB segments
        const segments = await Promise.all(
          chunks.map(async (chunk, i) => {
            return prisma.documentSegment.create({
              data: {
                documentId: document.id,
                content: chunk.content,
                position: chunk.index,
                charCount: chunk.content.length,
                embedding: JSON.stringify(vectors[i]),
              },
            });
          })
        );

        // 4. 写入向量存储
        await vectorStore.upsert(
          segments.map((seg, i) => ({
            id: seg.id,
            vector: vectors[i],
            metadata: {
              datasetId: dataset.id,
              documentId: document.id,
              documentName: document.name,
              segmentId: seg.id,
            },
          }))
        );

        // 5. 更新状态
        await prisma.document.update({
          where: { id: document.id },
          data: { status: 'COMPLETED' },
        });
        await prisma.dataset.update({
          where: { id: dataset.id },
          data: {
            documentCount: { increment: 1 },
            segmentCount: { increment: segments.length },
            status: 'READY',
          },
        });

        log.info('Document indexed', {
          documentId: document.id,
          segmentCount: segments.length,
          durationMs: Date.now() - start,
        });
      } catch (err) {
        await prisma.document.update({
          where: { id: document.id },
          data: {
            status: 'ERROR',
            errorMsg: err instanceof Error ? err.message : String(err),
          },
        });
        await prisma.dataset.update({
          where: { id: dataset.id },
          data: { status: 'ERROR' },
        });
        throw err;
      }
    },

    // ─── 检索 ───

    async retrieve(query: string, options?: RetrievalOptions): Promise<RetrievalResult[]> {
      const topK = options?.topK ?? 5;
      const minScore = options?.minScore ?? 0.3;
      const start = Date.now();

      const queryVector = await embedding.embed(query);

      const filter = options?.datasetIds?.length
        ? undefined
        : undefined;

      const searchResults = await vectorStore.search(queryVector, {
        topK: topK * 2,
        minScore,
        filter,
      });

      // 按 datasetId 过滤（如有限制）
      let filtered = searchResults;
      if (options?.datasetIds?.length) {
        const allowedSets = new Set(options.datasetIds);
        filtered = searchResults.filter(r =>
          allowedSets.has(r.metadata.datasetId as string)
        );
      }

      const results = filtered.slice(0, topK).map(r => ({
        content: '',
        score: r.score,
        documentId: r.metadata.documentId as string,
        documentName: r.metadata.documentName as string,
        segmentId: r.metadata.segmentId as string,
      }));

      // 加载 segment 文本内容
      for (const result of results) {
        const segment = await prisma.documentSegment.findUnique({
          where: { id: result.segmentId },
        });
        if (segment) result.content = segment.content;
      }

      log.info('Retrieval completed', {
        query: query.slice(0, 80),
        topK,
        resultCount: results.length,
        topScore: results[0]?.score,
        durationMs: Date.now() - start,
      });

      return results;
    },

    // ─── 启动恢复 ───

    /**
     * 从数据库恢复所有已索引的向量到 VectorStore
     * 应在服务启动时调用，确保 InMemoryVectorStore 在重启后可用
     */
    async warmup(): Promise<void> {
      const start = Date.now();

      const segments = await prisma.documentSegment.findMany({
        where: { embedding: { not: null } },
        include: { document: { select: { name: true, datasetId: true } } },
      });

      if (segments.length === 0) {
        log.info('Warmup: no segments to restore');
        return;
      }

      const entries = segments.map(seg => ({
        id: seg.id,
        vector: JSON.parse(seg.embedding!) as number[],
        metadata: {
          datasetId: seg.document.datasetId,
          documentId: seg.documentId,
          documentName: seg.document.name,
          segmentId: seg.id,
        },
      }));

      await vectorStore.upsert(entries);

      log.info('Warmup: vectors restored from DB', {
        segmentCount: entries.length,
        durationMs: Date.now() - start,
      });
    },

    // ─── 工具方法 ───

    async getDocuments(datasetId: string) {
      return prisma.document.findMany({
        where: { datasetId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          contentType: true,
          charCount: true,
          status: true,
          errorMsg: true,
          createdAt: true,
          _count: { select: { segments: true } },
        },
      });
    },

    async deleteDocument(documentId: string) {
      const segments = await prisma.documentSegment.findMany({
        where: { documentId },
        select: { id: true },
      });
      if (segments.length > 0) {
        await vectorStore.deleteByIds(segments.map(s => s.id));
      }
      await prisma.document.delete({ where: { id: documentId } });
      log.info('Document deleted', { documentId, segmentsDeleted: segments.length });
    },
  };
}

export type KnowledgeService = ReturnType<typeof createKnowledgeService>;
