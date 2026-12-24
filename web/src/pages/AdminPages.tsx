import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AuditLogResponse,
  DocumentMeta,
  HealthStatus,
  IngestJobStatus,
  Ops,
  ReadinessStatus,
  api,
} from "../api";
import {
  Badge,
  EmptyState,
  KpiCard,
  PageHeader,
  Problem,
  formatDepartment,
  formatTimestamp,
} from "../components/Common";
import { useAction } from "../hooks/useAction";

export function AdminOperationsPage() {
  const [ops, setOps] = useState<Ops | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [ready, setReady] = useState<ReadinessStatus | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(
    () =>
      run(async () => {
        const [opsData, healthData, readyData] = await Promise.all([
          api.ops(),
          api.healthz(),
          api.readyz(),
        ]);
        setOps(opsData);
        setHealth(healthData);
        setReady(readyData);
      }),
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  const budgetPct =
    ops && ops.token_budget > 0
      ? Math.min(100, Math.round((ops.tokens_month / ops.token_budget) * 100))
      : 0;

  return (
    <>
      <PageHeader
        title="Operations & System Health"
        subtitle="Real-time organisation usage, AI token budget, circuit breaker state, and audit integrity."
        actions={
          <button type="button" className="quiet" onClick={load} disabled={busy}>
            Refresh
          </button>
        }
      />

      <Problem text={error} />

      {ops && (
        <>
          <div className="grid-4">
            <KpiCard
              label="24h Answers"
              value={Object.values(ops.answers_24h).reduce((a, b) => a + b, 0)}
              sub={
                Object.entries(ops.answers_24h)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(", ") || "none in 24h"
              }
            />
            <KpiCard
              label="p95 Latency (24h)"
              value={`${ops.p95_latency_ms_24h} ms`}
              sub={`Model: ${ops.model}`}
            />
            <KpiCard
              label="Monthly Tokens"
              value={`${ops.tokens_month.toLocaleString()}`}
              sub={`${budgetPct}% of ${ops.token_budget.toLocaleString()} limit`}
            />
            <KpiCard
              label="Est. Cost (Month)"
              value={`$${ops.cost_usd_month.toFixed(4)}`}
              sub={`Circuit: ${ops.circuit}`}
            />
          </div>

          <section>
            <div className="row-between" style={{ marginBottom: "0.35rem" }}>
              <h3>Monthly Token Budget Utilisation</h3>
              <Badge tone={budgetPct >= 90 ? "bad" : budgetPct >= 70 ? "warn" : "good"}>
                {budgetPct}% used
              </Badge>
            </div>
            <div className="meter" role="progressbar" aria-valuenow={budgetPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="meter-fill" style={{ width: `${budgetPct}%` }} />
            </div>
            <p className="note" style={{ marginBottom: 0 }}>
              {ops.tokens_month.toLocaleString()} of {ops.token_budget.toLocaleString()} monthly
              tokens consumed. Model calls degrade gracefully to closest passages once exhausted.
            </p>
          </section>

          <div className="grid-2">
            <section>
              <h3>Service &amp; Security Controls</h3>
              <div className="table-wrap">
                <table>
                  <tbody>
                    <tr>
                      <th scope="row">Audit log</th>
                      <td>
                        <Badge tone={ops.audit_chain_intact ? "good" : "bad"}>
                          {ops.audit_chain_intact ? "chain intact" : "CHAIN BROKEN"}
                        </Badge>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Circuit breaker</th>
                      <td>
                        <Badge tone={ops.circuit === "open" ? "bad" : "good"}>
                          {ops.circuit}
                        </Badge>
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Answer feedback</th>
                      <td>
                        {ops.feedback.up} useful, {ops.feedback.down} not useful
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Liveness (/healthz)</th>
                      <td>
                        {health ? `${health.status} (v${health.version ?? "1"})` : "—"}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">Readiness (/readyz)</th>
                      <td>
                        {ready
                          ? `${ready.status} (${ready.documents ?? 0} total indexed documents)`
                          : "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h3>Background Ingest Queue</h3>
              {!ops.jobs || Object.keys(ops.jobs).length === 0 ? (
                <EmptyState
                  title="No queued jobs recorded"
                  detail="Jobs submitted via Policy Management appear here with queued, running, done, or dead counts."
                />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Job Status</th>
                        <th>Count</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(ops.jobs).map(([status, count]) => (
                        <tr key={status}>
                          <td>
                            <Badge tone={status === "dead" ? "bad" : status === "done" ? "good" : "teal"}>
                              {status}
                            </Badge>
                          </td>
                          <td>{count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

export function AdminPoliciesPage() {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [docId, setDocId] = useState("");
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("general");
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [activeJob, setActiveJob] = useState<IngestJobStatus | null>(null);
  const { busy, error, run } = useAction();

  const loadDocs = useCallback(
    () =>
      run(async () => {
        setDocs((await api.documents()).documents);
      }),
    [run],
  );

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const submitSync = (event: FormEvent) => {
    event.preventDefault();
    setNotice("");
    run(async () => {
      const res = await api.saveDocument({ id: docId, title, department, body });
      setNotice(`Document '${docId}' saved synchronously: ${res.result}.`);
      setDocs((await api.documents()).documents);
    });
  };

  const submitAsync = () => {
    setNotice("");
    run(async () => {
      const res = await api.enqueueIngestJob({ id: docId, title, department, body });
      setNotice(
        `Queued background ingest job #${res.job_id} (${res.new ? "new job" : "deduplicated"}).`,
      );
      setActiveJob(await api.jobStatus(res.job_id));
    });
  };

  const refreshJob = () => {
    if (!activeJob) return;
    run(async () => {
      const status = await api.jobStatus(activeJob.id);
      setActiveJob(status);
      if (status.status === "done") {
        setDocs((await api.documents()).documents);
      }
    });
  };

  return (
    <>
      <PageHeader
        title="Policy Management & Ingestion"
        subtitle="Add or update organisation policy documents synchronously or via the background worker queue."
      />

      <Problem text={error} />
      {notice && (
        <div className="banner good" role="status">
          {notice}
        </div>
      )}

      <div className="grid-2">
        <section>
          <h3>Publish / Update Policy Document</h3>
          <p className="note">
            Saving unchanged content is idempotent and preserves the current version. Markdown
            headings (<span className="mono">## Section</span>) become searchable citations.
          </p>
          <form onSubmit={submitSync}>
            <label htmlFor="admin-doc-id">Document ID (lowercase letters, digits, hyphens)</label>
            <input
              id="admin-doc-id"
              required
              pattern="^[a-z0-9][a-z0-9-]{1,60}$"
              maxLength={61}
              placeholder="e.g., remote-work-policy"
              value={docId}
              onChange={(e) => setDocId(e.target.value)}
            />
            <label htmlFor="admin-doc-title">Policy title</label>
            <input
              id="admin-doc-title"
              required
              maxLength={120}
              placeholder="e.g., Remote Work Policy"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <label htmlFor="admin-doc-dept">Department scope</label>
            <input
              id="admin-doc-dept"
              required
              pattern="^[a-z0-9][a-z0-9-]{1,60}$"
              maxLength={61}
              placeholder="general, engineering, finance, it"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <label htmlFor="admin-doc-body">Markdown policy text</label>
            <textarea
              id="admin-doc-body"
              rows={6}
              required
              maxLength={50000}
              placeholder={"## Purpose\nDescribe the policy rules here..."}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <div className="row">
              <button type="submit" disabled={busy}>
                Save document
              </button>
              <button
                type="button"
                className="quiet"
                disabled={busy || !docId || !title || !department || !body}
                onClick={submitAsync}
              >
                Queue background job
              </button>
            </div>
          </form>

          {activeJob && (
            <div className="banner info" style={{ marginTop: "0.9rem" }}>
              <div className="row-between">
                <strong>
                  Ingest Job #{activeJob.id}: {activeJob.status}
                </strong>
                <button type="button" className="quiet sm" onClick={refreshJob} disabled={busy}>
                  Refresh status
                </button>
              </div>
              <div className="note" style={{ marginTop: "0.25rem" }}>
                Attempts: {activeJob.attempts}
                {activeJob.last_error ? ` · Last error: ${activeJob.last_error}` : ""}
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="row-between" style={{ marginBottom: "0.6rem" }}>
            <h3>Organisation Catalogue ({docs.length})</h3>
            <button type="button" className="quiet sm" onClick={loadDocs} disabled={busy}>
              Refresh
            </button>
          </div>
          {docs.length === 0 ? (
            <EmptyState
              title="No documents indexed"
              detail="Add a policy document using the ingestion form."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Department</th>
                    <th>Ver.</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td className="mono">{d.id}</td>
                      <td>{d.title}</td>
                      <td>
                        <Badge tone={d.department === "general" ? "brand" : "teal"}>
                          {formatDepartment(d.department)}
                        </Badge>
                      </td>
                      <td>v{d.version}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

export function AdminAuditPage() {
  const [audit, setAudit] = useState<AuditLogResponse | null>(null);
  const [actionFilter, setActionFilter] = useState("all");
  const { busy, error, run } = useAction();

  const load = useCallback(
    () =>
      run(async () => {
        setAudit(await api.audit());
      }),
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  const actions = useMemo(
    () => Array.from(new Set((audit?.events ?? []).map((e) => e.action))).sort(),
    [audit],
  );

  const visibleEvents = useMemo(
    () =>
      (audit?.events ?? []).filter(
        (e) => actionFilter === "all" || e.action === actionFilter,
      ),
    [audit, actionFilter],
  );

  return (
    <>
      <PageHeader
        title="Audit Logs"
        subtitle="Tamper-evident hash-chained security and data-change audit trail for your organisation."
        actions={
          <button type="button" className="quiet" onClick={load} disabled={busy}>
            Refresh
          </button>
        }
      />

      <Problem text={error} />

      {audit && (
        <>
          <div className={audit.chain_intact ? "banner good" : "banner bad"}>
            <strong>
              {audit.chain_intact
                ? "Audit hash chain intact"
                : "AUDIT CHAIN INTEGRITY FAILURE DETECTED"}
            </strong>{" "}
            — Showing up to 100 latest security/business audit events (separate from stdout HTTP
            application logs).
          </div>

          <section>
            <div className="row-between" style={{ marginBottom: "0.75rem" }}>
              <h3>Events ({visibleEvents.length})</h3>
              <div className="row">
                <label
                  htmlFor="audit-action-filter"
                  style={{ margin: 0, fontWeight: 500, fontSize: "0.85rem" }}
                >
                  Action
                </label>
                <select
                  id="audit-action-filter"
                  style={{ width: "auto", margin: 0 }}
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                >
                  <option value="all">All actions</option>
                  {actions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {visibleEvents.length === 0 ? (
              <EmptyState
                title="No matching audit events"
                detail="Recorded logins, lockouts, document saves, ticket creations, and privacy erasures appear here."
              />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Seq</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Detail</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEvents.map((ev) => (
                      <tr key={ev.seq}>
                        <td className="mono">{ev.seq}</td>
                        <td className="mono">{ev.actor_id}</td>
                        <td>
                          <Badge tone={ev.action === "account_locked" ? "bad" : "brand"}>
                            {ev.action}
                          </Badge>
                        </td>
                        <td className="mono">{ev.detail || "—"}</td>
                        <td className="note">{formatTimestamp(ev.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

export function AdminGovernanceRoadmapPage() {
  return (
    <>
      <PageHeader
        title="Governance Roadmap (Phase E)"
        subtitle="Planned enterprise administrative capabilities that require backend schema and API extensions."
        actions={<Badge tone="warn">Not Yet Implemented in Backend</Badge>}
      />

      <div className="grid-3">
        <section>
          <h3>Approvals &amp; Lifecycle</h3>
          <p className="note">
            Multi-stage policy workflow (Draft → Under Review → Pending Approval → Published →
            Archived) with separation of author and approver duties.
          </p>
        </section>
        <section>
          <h3>User &amp; Role Management</h3>
          <p className="note">
            Organisation-scoped admin CRUD for onboarding staff, assigning department memberships,
            and unlocking accounts without CLI seeding.
          </p>
        </section>
        <section>
          <h3>Compliance &amp; Regulatory Reports</h3>
          <p className="note">
            Employee acknowledgement completion rates, overdue policy review alerts, and external
            regulation-to-control mappings.
          </p>
        </section>
      </div>
    </>
  );
}
