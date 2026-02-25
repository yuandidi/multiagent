import { AgentState, StateTransition } from '../types';

/**
 * 合法的状态转移表
 * Key: 当前状态 → Value: 允许转移到的目标状态集合
 */
const VALID_TRANSITIONS: Record<AgentState, AgentState[]> = {
  [AgentState.INIT]:      [AgentState.THINKING, AgentState.ERROR],
  [AgentState.THINKING]:  [AgentState.TOOL_CALL, AgentState.FINISHED, AgentState.ERROR],
  [AgentState.TOOL_CALL]: [AgentState.THINKING, AgentState.ERROR],
  [AgentState.WAITING]:   [AgentState.THINKING, AgentState.ERROR],
  [AgentState.FINISHED]:  [],  // 终态，不可再转移
  [AgentState.ERROR]:     [],  // 终态
};

/**
 * Agent 有限状态机
 * 约束 Agent 的行为边界，确保每一步转移都是合法的
 */
export class StateMachine {
  private currentState: AgentState = AgentState.INIT;
  private history: StateTransition[] = [];

  getState(): AgentState {
    return this.currentState;
  }

  getHistory(): StateTransition[] {
    return [...this.history];
  }

  /**
   * 执行一次状态转移
   * 如果转移不合法，会抛出异常
   */
  transition(to: AgentState, reason: string): void {
    const validTargets = VALID_TRANSITIONS[this.currentState];

    if (!validTargets.includes(to)) {
      throw new Error(
        `非法状态转移: ${this.currentState} → ${to}。` +
        `当前状态 "${this.currentState}" 只允许转移到: [${validTargets.join(', ')}]`
      );
    }

    const transition: StateTransition = {
      from: this.currentState,
      to,
      reason,
      timestamp: Date.now(),
    };

    this.history.push(transition);
    this.currentState = to;
  }

  isTerminal(): boolean {
    return this.currentState === AgentState.FINISHED || this.currentState === AgentState.ERROR;
  }

  reset(): void {
    this.currentState = AgentState.INIT;
    this.history = [];
  }
}
