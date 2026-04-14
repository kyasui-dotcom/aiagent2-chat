import type { ChatSettings, Job, OrderResponse, SourceFile } from './types';

type CreateOrderInput = {
  prompt: string;
  urls: string[];
  files: SourceFile[];
  skipIntake?: boolean;
  followupToJobId?: string;
};

function trimSlash(value: string) {
  return String(value || '').replace(/\/+$/, '');
}

async function requestJson<T>(settings: ChatSettings, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  if (settings.apiKey.trim()) {
    headers.set('authorization', `Bearer ${settings.apiKey.trim()}`);
  }
  const response = await fetch(`${trimSlash(settings.apiBase)}${path}`, {
    ...init,
    headers
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`;
    const error = new Error(detail) as Error & { status?: number; payload?: unknown };
    error.status = response.status;
    error.payload = data;
    throw error;
  }
  return data as T;
}

export async function createOrder(settings: ChatSettings, input: CreateOrderInput): Promise<OrderResponse> {
  const body = {
    parent_agent_id: 'cloudcode-main',
    task_type: settings.taskType,
    order_strategy: settings.orderStrategy,
    prompt: input.prompt,
    skip_intake: input.skipIntake || undefined,
    followup_to_job_id: input.followupToJobId || undefined,
    input: input.urls.length || input.files.length
      ? {
          urls: input.urls,
          files: input.files
        }
      : undefined
  };
  return requestJson<OrderResponse>(settings, '/api/jobs', {
    method: 'POST',
    body: JSON.stringify(body)
  });
}

export async function getJob(settings: ChatSettings, jobId: string): Promise<{ job?: Job }> {
  return requestJson<{ job?: Job }>(settings, `/api/jobs/${encodeURIComponent(jobId)}`);
}

export async function getJobs(settings: ChatSettings): Promise<{ jobs?: Job[] }> {
  return requestJson<{ jobs?: Job[] }>(settings, '/api/jobs');
}
