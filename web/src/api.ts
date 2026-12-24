// Every call to the server goes through this file.

export type User = { email: string; role: string; departments: string[] };

export type Citation = { number: number; doc_id: string; title: string; section: string };

export type Answer = {
  status: "answered" | "not_found" | "blocked" | "degraded";
  text: string;
  citations: Citation[];
  model?: string;
  input_tokens?: number;
  output_tokens?: number;
  cached: boolean;
  interaction_id: string;
};

export type DocumentMeta = {
  id: string;
  title: string;
  department: string;
  version: number;
};

export type DocumentInput = {
  id: string;
  title: string;
  department: string;
  body: string;
};

export type Pending = { token: string; tool: string; args: Record<string, string> };

export type AgentResult = {
  status: "answered" | "needs_approval" | "stopped" | "blocked";
  text: string;
  steps: string[];
  pending: Pending | null;
};

export type Ticket = {
  id: string;
  title: string;
  category: string;
  status: string;
  created?: boolean;
};

export type MyDataExport = {
  profile: { email: string; role: string; departments: string[] };
  questions: { question_masked: string; status: string; created_at: number }[];
  feedback: { interaction_id: string; rating: number }[];
  tickets: { id: string; title: string; body: string; status: string }[];
};

export type Ops = {
  answers_24h: Record<string, number>;
  p95_latency_ms_24h: number;
  tokens_month: number;
  token_budget: number;
  cost_usd_month: number;
  feedback: { up: number; down: number };
  jobs?: Record<string, number>;
  model: string;
  circuit: string;
  audit_chain_intact: boolean;
};

export type AuditEvent = {
  seq: number;
  actor_id: string;
  action: string;
  detail: string;
  created_at: number;
};

export type AuditLogResponse = {
  chain_intact: boolean;
  events: AuditEvent[];
};

export type IngestJobStatus = {
  id: number;
  status: string;
  attempts: number;
  last_error: string;
};

export type HealthStatus = { status: string; version?: string };
export type ReadinessStatus = { status: string; documents?: number };

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T>(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const reply = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "policydesk",
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await reply.json().catch(() => null);
  if (!reply.ok) {
    throw new ApiError(data?.error?.message ?? "The server did not answer.", reply.status);
  }
  return data as T;
}

export const api = {
  me: () => call<{ user: User }>("GET", "/api/me"),
  login: (email: string, password: string) =>
    call<{ user: User }>("POST", "/api/login", { email, password }),
  logout: () => call("POST", "/api/logout"),
  documents: () => call<{ documents: DocumentMeta[] }>("GET", "/api/documents"),
  saveDocument: (doc: DocumentInput) =>
    call<{ result: "created" | "updated" | "unchanged" }>("POST", "/api/documents", doc),
  ask: (question: string) => call<Answer>("POST", "/api/ask", { question }),
  feedback: (interaction_id: string, rating: 1 | -1) =>
    call("POST", "/api/feedback", { interaction_id, rating }),
  agent: (request: string) => call<AgentResult>("POST", "/api/agent", { request }),
  confirm: (token: string) => call<Ticket>("POST", "/api/agent/confirm", { token }),
  tickets: () => call<{ tickets: Ticket[] }>("GET", "/api/tickets"),
  createTicket: (title: string, body: string, idempotencyKey: string) =>
    call<Ticket>("POST", "/api/tickets", { title, body }, { "Idempotency-Key": idempotencyKey }),
  exportData: () => call<MyDataExport>("GET", "/api/me/data"),
  eraseData: () => call<Record<string, number>>("DELETE", "/api/me/data"),
  ops: () => call<Ops>("GET", "/api/admin/ops"),
  audit: () => call<AuditLogResponse>("GET", "/api/admin/audit"),
  enqueueIngestJob: (doc: DocumentInput) =>
    call<{ job_id: number; new: boolean }>("POST", "/api/admin/ingest-jobs", doc),
  jobStatus: (jobId: number) => call<IngestJobStatus>("GET", `/api/admin/jobs/${jobId}`),
  healthz: () => call<HealthStatus>("GET", "/healthz"),
  readyz: () => call<ReadinessStatus>("GET", "/readyz"),
};
