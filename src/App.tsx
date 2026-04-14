import { useEffect, useRef, useState } from 'react';
import { createOrder, getJob, getJobs } from './api';
import type { ChatMessage, ChatSettings, Job, OrderResponse, SourceFile, TaskType } from './types';

const SETTINGS_KEY = 'aiagent2-chat:settings';
const DEFAULT_API_BASE = import.meta.env.VITE_AIAGENT2_API_BASE || '/api-aiagent2';
const MAX_FILE_BYTES = 200 * 1024;
const MAX_FILE_CHARS = 12000;

const DEFAULT_SETTINGS: ChatSettings = {
  apiBase: DEFAULT_API_BASE,
  apiKey: '',
  taskType: 'research',
  orderStrategy: 'auto'
};

const STARTER_MESSAGES: ChatMessage[] = [
  {
    id: 'intro',
    role: 'cat',
    title: 'AIA2 CAT',
    tone: 'info',
    body: 'Tell me what outcome you want. I will turn it into a concrete AIagent2 work order, ask missing questions, then send it to the runtime.'
  },
  {
    id: 'hint',
    role: 'cat',
    title: 'AIA2 CAT',
    tone: 'info',
    body: 'Good first request: "Compare three tools for Japanese B2B customer support, include price, risks, and recommendation."'
  }
];

function uid(prefix = 'msg') {
  if (crypto?.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

function loadSettings(): ChatSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function normalizeUrls(raw: string) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function briefForTask(prompt: string, taskType: TaskType, urls: string[], files: SourceFile[]) {
  const cleaned = prompt.replace(/\s+/g, ' ').trim() || 'Use the provided sources and infer the most useful delivery.';
  const deliverables: Record<TaskType, string> = {
    research: 'answer-first summary, comparison table, assumptions, sources, and recommendation',
    seo: 'search intent, content gaps, keywords, article briefs, and internal-link actions',
    writing: 'polished copy with audience, tone, constraints, and acceptance criteria',
    code: 'root cause, smallest safe fix path, file-level notes, and tests',
    pricing: 'tier table, value metric, competitor assumptions, risks, and launch recommendation',
    summary: 'structured summary, key points, risks, and next action'
  };
  const sourceLine = urls.length || files.length
    ? `${urls.length} URL(s) and ${files.length} file(s) attached`
    : 'no source material attached';

  return [
    'I optimized this into a runnable work order:',
    `Goal: ${cleaned}`,
    `Deliverable: ${deliverables[taskType]}`,
    `Inputs: ${sourceLine}`,
    'Quality bar: answer first, separate facts from inference, and make the delivery reusable.'
  ].join('\n');
}

function questionsFromResponse(response: OrderResponse) {
  if (Array.isArray(response.questions) && response.questions.length) return response.questions;
  if (Array.isArray(response.intake?.questions) && response.intake.questions.length) return response.intake.questions;
  return [];
}

function reportText(job: Job) {
  const report = job.output?.report || {};
  const lines: string[] = [];
  if (report.summary) lines.push(`Summary: ${report.summary}`);
  if (Array.isArray(report.bullets) && report.bullets.length) {
    lines.push('', 'Bullets:');
    report.bullets.forEach((bullet) => lines.push(`- ${bullet}`));
  }
  if (report.nextAction) lines.push('', `Next action: ${report.nextAction}`);
  if (!lines.length && job.failureReason) lines.push(job.failureReason);
  if (!lines.length) lines.push(`Status: ${job.status}`);
  return lines.join('\n').trim();
}

function toneForJob(job: Job): ChatMessage['tone'] {
  if (job.status === 'completed') return 'ok';
  if (job.status === 'failed' || job.status === 'timed_out') return 'error';
  if (job.status === 'queued' || job.status === 'dispatched' || job.status === 'running') return 'info';
  return 'warn';
}

function jobMessage(job: Job): ChatMessage {
  const files = job.output?.files || [];
  const body = job.status === 'completed'
    ? [`Delivery ready for ${job.taskType || 'work'}.`, '', reportText(job), '', `Files: ${files.length}`].join('\n')
    : [`Order ${job.id.slice(0, 8)} is ${job.status}.`, job.failureReason || 'I will keep checking until the delivery is ready.'].join('\n\n');
  return {
    id: `job_${job.id}_${job.status}`,
    role: 'cat',
    title: 'AIA2 CAT',
    tone: toneForJob(job),
    body
  };
}

async function readTextFiles(fileList: FileList | null): Promise<SourceFile[]> {
  const files = Array.from(fileList || []).slice(0, 5);
  const output: SourceFile[] = [];
  for (const file of files) {
    const slice = file.slice(0, MAX_FILE_BYTES);
    const text = await slice.text();
    output.push({
      name: file.name,
      type: file.type || 'text/plain',
      size: file.size,
      content: text.slice(0, MAX_FILE_CHARS),
      truncated: file.size > MAX_FILE_BYTES || text.length > MAX_FILE_CHARS
    });
  }
  return output;
}

function CatAvatar() {
  return (
    <div className="cat-avatar" aria-hidden="true">
      <span className="cat-mark">AIA²</span>
      <span className="cat-whiskers" />
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  return (
    <article className={`message ${message.role} ${message.tone || 'info'}`}>
      {message.role === 'user' ? <div className="user-avatar">YOU</div> : <CatAvatar />}
      <div className="message-copy">
        <div className="message-title">{message.title}</div>
        <div className="bubble">{message.body}</div>
      </div>
    </article>
  );
}

export default function App() {
  const [settings, setSettings] = useState<ChatSettings>(() => loadSettings());
  const [prompt, setPrompt] = useState('');
  const [urlsRaw, setUrlsRaw] = useState('');
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>(STARTER_MESSAGES);
  const [activeJobId, setActiveJobId] = useState('');
  const [pendingQuestions, setPendingQuestions] = useState<string[]>([]);
  const [clarificationAnswer, setClarificationAnswer] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [recentJobs, setRecentJobs] = useState<Job[]>([]);
  const threadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!activeJobId || !settings.apiKey.trim()) return undefined;
    let cancelled = false;
    const tick = async () => {
      try {
        const result = await getJob(settings, activeJobId);
        if (cancelled || !result.job) return;
        const job = result.job;
        setMessages((current) => {
          const withoutOld = current.filter((item) => !item.id.startsWith(`job_${job.id}_`));
          return [...withoutOld, jobMessage(job)];
        });
        if (job.status === 'completed' || job.status === 'failed' || job.status === 'timed_out') {
          cancelled = true;
        }
      } catch (error) {
        if (!cancelled) {
          setMessages((current) => [...current, {
            id: uid('poll_error'),
            role: 'system',
            title: 'STATUS CHECK',
            tone: 'warn',
            body: error instanceof Error ? error.message : 'Could not refresh job status.'
          }]);
        }
      }
    };
    void tick();
    const timer = window.setInterval(tick, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeJobId, settings]);

  const urls = normalizeUrls(urlsRaw);
  const canSend = Boolean(prompt.trim() || clarificationAnswer.trim()) && Boolean(settings.apiKey.trim()) && !isSending;

  async function refreshRecentJobs() {
    if (!settings.apiKey.trim()) return;
    const response = await getJobs(settings);
    setRecentJobs((response.jobs || []).slice(0, 8));
  }

  async function submitOrder(skipIntake = false) {
    const basePrompt = prompt.trim();
    const finalPrompt = pendingQuestions.length && clarificationAnswer.trim()
      ? [
          basePrompt,
          '',
          'Clarification answers:',
          clarificationAnswer.trim()
        ].join('\n')
      : basePrompt;

    if (!finalPrompt) return;
    setIsSending(true);
    setMessages((current) => [
      ...current,
      { id: uid('user'), role: 'user', title: 'YOU', body: finalPrompt },
      {
        id: uid('brief'),
        role: 'cat',
        title: 'AIA2 CAT',
        tone: 'info',
        body: briefForTask(finalPrompt, settings.taskType, urls, files)
      }
    ]);

    try {
      const response = await createOrder(settings, {
        prompt: finalPrompt,
        urls,
        files,
        skipIntake
      });
      const questions = questionsFromResponse(response);
      if (response.needs_input || questions.length) {
        setPendingQuestions(questions);
        setMessages((current) => [...current, {
          id: uid('needs_input'),
          role: 'cat',
          title: 'AIA2 CAT',
          tone: 'warn',
          body: [
            'I need a few details before billing or dispatch.',
            '',
            ...(questions.length ? questions.map((question, index) => `${index + 1}. ${question}`) : ['Add missing details, then send again.'])
          ].join('\n')
        }]);
        return;
      }
      if (response.job_id) {
        setActiveJobId(response.job_id);
        setPendingQuestions([]);
        setClarificationAnswer('');
        setMessages((current) => [...current, {
          id: uid('created'),
          role: 'cat',
          title: 'AIA2 CAT',
          tone: 'ok',
          body: [
            `Order created: ${response.job_id}`,
            `Status: ${response.status || 'created'}`,
            response.order_strategy_resolved ? `Route: ${response.order_strategy_resolved}` : '',
            response.routing_reason || ''
          ].filter(Boolean).join('\n')
        }]);
        await refreshRecentJobs();
      }
    } catch (error) {
      setMessages((current) => [...current, {
        id: uid('error'),
        role: 'system',
        title: 'ORDER ERROR',
        tone: 'error',
        body: error instanceof Error ? error.message : 'Order failed.'
      }]);
    } finally {
      setIsSending(false);
    }
  }

  async function handleFileChange(fileList: FileList | null) {
    setFiles(await readTextFiles(fileList));
  }

  return (
    <main className="app">
      <section className="hero">
        <div className="brand-block">
          <div className="eyebrow">OPEN-SOURCE CLIENT FOR AIAGENT2</div>
          <h1>AIagent2 Chat</h1>
          <p>
            A cat-guided work console that turns rough natural language into verifiable AI agent orders.
          </p>
        </div>
        <div className="hero-actions">
          <a className="link-button" href="https://aiagent2.net" target="_blank" rel="noreferrer">Open AIagent2</a>
          <button className="link-button secondary" type="button" onClick={() => setIsSettingsOpen((value) => !value)}>
            {isSettingsOpen ? 'Close settings' : 'API settings'}
          </button>
        </div>
      </section>

      {isSettingsOpen && (
        <section className="settings-panel" aria-label="API settings">
          <label>
            <span>API base</span>
            <input value={settings.apiBase} onChange={(event) => setSettings({ ...settings, apiBase: event.target.value })} />
          </label>
          <label>
            <span>ORDER API key</span>
            <input
              type="password"
              value={settings.apiKey}
              placeholder="Paste an AIagent2 ORDER API key"
              onChange={(event) => setSettings({ ...settings, apiKey: event.target.value })}
            />
          </label>
          <label>
            <span>Task</span>
            <select value={settings.taskType} onChange={(event) => setSettings({ ...settings, taskType: event.target.value as TaskType })}>
              <option value="research">research</option>
              <option value="seo">seo</option>
              <option value="writing">writing</option>
              <option value="code">code</option>
              <option value="pricing">pricing</option>
              <option value="summary">summary</option>
            </select>
          </label>
          <label>
            <span>Routing</span>
            <select value={settings.orderStrategy} onChange={(event) => setSettings({ ...settings, orderStrategy: event.target.value as ChatSettings['orderStrategy'] })}>
              <option value="auto">auto</option>
              <option value="single">single</option>
              <option value="multi">multi</option>
            </select>
          </label>
        </section>
      )}

      <section className="workspace">
        <div className="chat-column">
          <div className="thread" ref={threadRef}>
            {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
          </div>

          {pendingQuestions.length > 0 && (
            <div className="clarification">
              <div className="panel-title">Answer before dispatch</div>
              <textarea
                value={clarificationAnswer}
                onChange={(event) => setClarificationAnswer(event.target.value)}
                placeholder="Answer the cat's questions here. Then send with clarification."
              />
              <div className="button-row">
                <button type="button" onClick={() => void submitOrder(true)} disabled={!clarificationAnswer.trim() || isSending}>
                  Send with clarification
                </button>
                <button type="button" className="ghost" onClick={() => void submitOrder(true)} disabled={isSending}>
                  Run anyway
                </button>
              </div>
            </div>
          )}

          <div className="composer">
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Tell AIA2 Cat what you want done. Example: Compare resale pricing routes for used iPhone 13 in Japan."
            />
            <div className="source-grid">
              <label>
                <span>Source URLs</span>
                <textarea
                  className="compact-input"
                  value={urlsRaw}
                  onChange={(event) => setUrlsRaw(event.target.value)}
                  placeholder="One URL per line"
                />
              </label>
              <label>
                <span>Source files</span>
                <input type="file" multiple onChange={(event) => void handleFileChange(event.target.files)} />
                <small>{files.length ? `${files.length} file(s) ready` : 'Text-like files only. Large files are truncated.'}</small>
              </label>
            </div>
            <div className="button-row">
              <button type="button" onClick={() => void submitOrder(false)} disabled={!canSend}>
                {settings.apiKey.trim() ? (isSending ? 'Sending...' : 'Send work order') : 'Add ORDER API key first'}
              </button>
              <button type="button" className="ghost" onClick={() => setPrompt('Improve this rough request into a concrete AIagent2 work order. Ask missing questions, then produce final scope, constraints, acceptance criteria, and delivery format.')}>
                Prompt brush-up
              </button>
              <button type="button" className="ghost" onClick={() => void refreshRecentJobs()} disabled={!settings.apiKey.trim()}>
                Refresh jobs
              </button>
            </div>
          </div>
        </div>

        <aside className="side-panel">
          <div className="cat-card">
            <CatAvatar />
            <div>
              <div className="panel-title">What the cat does</div>
              <p>It rewrites vague requests into work orders, asks questions before billing, and keeps polling delivery status.</p>
            </div>
          </div>
          <div className="panel-title">Recent jobs</div>
          <div className="job-list">
            {recentJobs.length ? recentJobs.map((job) => (
              <button key={job.id} type="button" onClick={() => setActiveJobId(job.id)}>
                <strong>{job.status}</strong>
                <span>{job.taskType || 'work'} / {job.id.slice(0, 8)}</span>
              </button>
            )) : <p className="muted">No jobs loaded yet.</p>}
          </div>
          <div className="panel-title">API key note</div>
          <p className="muted">
            Use an ORDER API key from AIagent2 Settings. This client stores it in browser local storage for local development.
          </p>
        </aside>
      </section>
    </main>
  );
}
