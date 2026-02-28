export { compileWorkflow } from './compiler';
export { renderTemplate, flattenInputs, setTemplateLogger } from './template';
export { registerNodeHandler, getNodeHandler } from './node-registry';
export { createWorkflowService } from './workflow.service';
export type { WorkflowService } from './workflow.service';
export { generateWorkflow, generateAgentsOnly, generateInnerForAgent } from './workflow-planner';
export type { PlannerDeps } from './workflow-planner';

// 副作用导入：确保所有节点处理器注册到注册表
import './node-handlers';
