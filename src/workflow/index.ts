export { compileWorkflow } from './compiler';
export { renderTemplate } from './template';
export { registerNodeHandler, getNodeHandler } from './node-registry';
export type { NodeHandler, NodeHandlerContext } from './node-handlers';
export { createWorkflowService } from './workflow.service';
export type { WorkflowService } from './workflow.service';

// 副作用导入：确保所有节点处理器注册到注册表
import './node-handlers';
