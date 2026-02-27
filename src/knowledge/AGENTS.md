# Module: knowledge

## Purpose
知识库与 RAG 引擎。支持文档上传、分块、向量化、语义检索，为 Agent 提供私有知识增强。

## Key Files
- `gemini-embedding.provider.ts` — Gemini text-embedding-004 嵌入模型实现
- `in-memory-vector.store.ts` — 内存向量存储（开发用，余弦相似度暴力搜索）
- `text-splitter.ts` — 递归字符文本分割器
- `knowledge.service.ts` — 核心编排：上传→分块→嵌入→存储→检索

## Patterns
- `EmbeddingProvider` / `VectorStore` / `TextSplitter` 均为 Interface，方便替换实现
- `createKnowledgeService` 使用 Factory function 模式（无状态编排，依赖注入）
- DB 操作通过 Prisma 直接调用（Dataset / Document / DocumentSegment 表）

## Dependencies
- 依赖: `types/knowledge`（接口定义）, `platform/db`（Prisma client）, `observability/logger`
- 被依赖: `api/handlers/knowledge.handler`（HTTP API）, `api/handlers/platform-chat.handler`（RAG 集成）
