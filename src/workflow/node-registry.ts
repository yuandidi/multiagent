import { WorkflowNodeType } from '../types';
import { NodeHandler } from './node-handlers';

/**
 * 节点处理器注册表 — 单一职责：注册 + 查找
 *
 * 与具体节点实现解耦，处理器在 node-handlers.ts 中通过
 * registerNodeHandler() 注册自身
 */
const handlers = new Map<WorkflowNodeType, NodeHandler>();

export function registerNodeHandler(type: WorkflowNodeType, handler: NodeHandler): void {
  handlers.set(type, handler);
}

export function getNodeHandler(type: WorkflowNodeType): NodeHandler {
  const handler = handlers.get(type);
  if (!handler) throw new Error(`Unknown workflow node type: "${type}"`);
  return handler;
}
