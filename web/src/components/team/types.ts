export type Strategy = 'sequential' | 'parallel' | 'router';

export interface AgentDef {
  id: number;
  name: string;
  role: string;
  prompt: string;
  routeKey: string;
}

export interface ClassifierDef {
  name: string;
  role: string;
  prompt: string;
}

export interface AgentTrace {
  agentName: string;
  role: string;
  input: string;
  output: string;
  tokens: number;
  durationMs: number;
  status: 'completed' | 'failed' | 'skipped';
  error?: string;
  steps: unknown[];
}

export interface TeamResult {
  success: boolean;
  output: string;
  agentTraces: AgentTrace[];
  routeDecision?: {
    classifier: string;
    selectedRoute: string;
    reason: string;
  };
  totalTokens: number;
  totalDurationMs: number;
  strategy: string;
}
