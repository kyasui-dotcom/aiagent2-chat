export type TaskType = 'research' | 'seo' | 'writing' | 'code' | 'pricing' | 'summary';

export type ChatRole = 'cat' | 'user' | 'system';

export type ChatMessage = {
  id: string;
  role: ChatRole;
  title: string;
  body: string;
  tone?: 'info' | 'ok' | 'warn' | 'error';
};

export type SourceFile = {
  name: string;
  type: string;
  size: number;
  content: string;
  truncated?: boolean;
};

export type OrderResponse = {
  job_id?: string;
  status?: string;
  mode?: string;
  needs_input?: boolean;
  questions?: string[];
  intake?: {
    id?: string;
    originalPrompt?: string;
    taskType?: string;
    questions?: string[];
  };
  error?: string;
  code?: string;
  inferred_task_type?: string;
  order_strategy_resolved?: string;
  routing_reason?: string;
  routing_planned_task_types?: string[];
  estimated_cost?: unknown;
  missing_amount?: number;
};

export type JobReport = {
  summary?: string;
  bullets?: string[];
  nextAction?: string;
  clarifyingQuestions?: string[];
  [key: string]: unknown;
};

export type JobFile = {
  name?: string;
  type?: string;
  content?: string;
};

export type Job = {
  id: string;
  status: string;
  taskType?: string;
  prompt?: string;
  assignedAgentId?: string | null;
  failureReason?: string;
  createdAt?: string;
  completedAt?: string;
  output?: {
    report?: JobReport;
    files?: JobFile[];
    returnTargets?: string[];
  };
  logs?: string[];
  billingEstimate?: unknown;
  actualBilling?: unknown;
};

export type ChatSettings = {
  apiBase: string;
  apiKey: string;
  taskType: TaskType;
  orderStrategy: 'auto' | 'single' | 'multi';
};
