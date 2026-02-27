/**
 * 知识库与 RAG 引擎的核心类型定义
 */

// ─── Embedding ───

/** 嵌入模型提供商的抽象接口 */
export interface EmbeddingProvider {
  readonly name: string;
  readonly dimension: number;

  /** 将单条文本转为向量 */
  embed(text: string): Promise<number[]>;

  /** 批量嵌入（减少 API 调用次数） */
  embedBatch(texts: string[]): Promise<number[][]>;
}

// ─── Vector Store ───

export interface VectorEntry {
  id: string;
  vector: number[];
  metadata: Record<string, unknown>;
}

export interface VectorSearchResult {
  id: string;
  score: number;
  metadata: Record<string, unknown>;
}

export interface VectorSearchOptions {
  topK?: number;
  /** 最低相似度阈值（0~1），低于此值的结果不返回 */
  minScore?: number;
  /** 元数据过滤条件 */
  filter?: Record<string, unknown>;
}

/** 向量数据库的抽象接口 */
export interface VectorStore {
  /** 插入或更新向量 */
  upsert(entries: VectorEntry[]): Promise<void>;

  /** 相似性搜索 */
  search(query: number[], options?: VectorSearchOptions): Promise<VectorSearchResult[]>;

  /** 按 ID 删除 */
  deleteByIds(ids: string[]): Promise<void>;

  /** 按元数据过滤删除（如删除某个 document 的所有 segments） */
  deleteByFilter(filter: Record<string, unknown>): Promise<void>;

  /** 返回当前存储的向量总数 */
  count(): Promise<number>;
}

// ─── Text Splitting ───

export interface TextChunk {
  content: string;
  /** 在原文中的字符偏移位置 */
  position: number;
  /** chunk 序号（从 0 开始） */
  index: number;
}

export interface TextSplitterOptions {
  chunkSize: number;
  chunkOverlap: number;
}

/** 文本分块器的抽象接口 */
export interface TextSplitter {
  split(text: string, options: TextSplitterOptions): TextChunk[];
}

// ─── Retrieval ───

export interface RetrievalResult {
  content: string;
  score: number;
  documentId: string;
  documentName: string;
  segmentId: string;
}

export interface RetrievalOptions {
  topK?: number;
  minScore?: number;
  datasetIds?: string[];
}
