import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AgentResult, Ticket, User, api } from "../api";
import { Badge, EmptyState, PageHeader, Problem } from "../components/Common";
import { useAction } from "../hooks/useAction";

function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `key-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function HelpdeskPage({ user }: { user: User }) {
  const [request, setRequest] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [queueFilter, setQueueFilter] = useState("all");
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();

  const load = useCallback(async () => setTickets((await api.tickets()).tickets), []);
  useEffect(() => {
    run(load);
  }, [run, load]);

  const submitAgent = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    run(async () => setResult(await api.agent(request)));
  };

  const confirmTicket = () =>
    run(async () => {
      const ticket = await api.confirm(result!.pending!.token);
      setMessage(`Ticket ${ticket.id} created for the ${ticket.category} queue.`);
      setResult(null);
      setRequest("");
      await load();
    });

  const submitDirect = (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    run(async () => {
      const created = await api.createTicket(title, body, newIdempotencyKey());
      setMessage(`Ticket ${created.id} created for the ${created.category} queue.`);
      setTitle("");
      setBody("");
      await load();
    });
  };

  const queues = useMemo(
    () => Array.from(new Set(tickets.map((t) => t.category))).sort(),
    [tickets],
  );

  const visibleTickets = useMemo(
    () => tickets.filter((t) => queueFilter === "all" || t.category === queueFilter),
    [tickets, queueFilter],
  );

  return (
    <>
      <PageHeader
        title="Helpdesk & Escalation"
        subtitle={
          user.role === "employee"
            ? "Draft support requests with the assistant (confirmed before submission) or file a ticket directly."
            : "Viewing organisation-wide support tickets and handling escalations."
        }
      />

      <Problem text={error} />
      {message && (
        <div className="banner good" role="status">
          {message}
        </div>
      )}

      <div className="grid-2">
        <section>
          <div className="row-between" style={{ marginBottom: "0.4rem" }}>
            <h3>Helpdesk assistant</h3>
            <Badge tone="teal">Approval Required</Badge>
          </div>
          <form onSubmit={submitAgent}>
            <label htmlFor="request">What do you need?</label>
            <textarea
              id="request"
              rows={3}
              required
              maxLength={500}
              placeholder="Describe the policy question or operational issue..."
              value={request}
              onChange={(e) => setRequest(e.target.value)}
            />
            <button type="submit" disabled={busy}>
              {busy ? "Working..." : "Send"}
            </button>
          </form>

          <div aria-live="polite" style={{ marginTop: "0.9rem" }}>
            {result && (
              <div className={result.pending ? "banner warn" : "banner info"}>
                <h4 style={{ marginBottom: "0.35rem" }}>
                  {result.pending ? "Check before sending" : "Reply"}
                </h4>
                <p className="answer">{result.text}</p>
                {result.pending && (
                  <>
                    <p style={{ marginBottom: "0.3rem" }}>
                      <strong>Title:</strong> {result.pending.args.title}
                    </p>
                    <p style={{ marginBottom: "0.6rem" }}>
                      <strong>Details:</strong> {result.pending.args.body}
                    </p>
                    <div className="row">
                      <button type="button" onClick={confirmTicket} disabled={busy}>
                        Create ticket
                      </button>
                      <button
                        type="button"
                        className="quiet"
                        onClick={() => setResult(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        <section>
          <div className="row-between" style={{ marginBottom: "0.4rem" }}>
            <h3>Direct Ticket Submission</h3>
            <Badge tone="brand">Auto-Triage Queue</Badge>
          </div>
          <form onSubmit={submitDirect}>
            <label htmlFor="ticket-title">Ticket title (5–80 chars)</label>
            <input
              id="ticket-title"
              required
              minLength={5}
              maxLength={80}
              placeholder="Short summary of your request"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <label htmlFor="ticket-body">Ticket details (10–1000 chars)</label>
            <textarea
              id="ticket-body"
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              placeholder="Provide context so support can route and resolve it..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <button type="submit" className="quiet" disabled={busy}>
              {busy ? "Submitting..." : "Submit ticket"}
            </button>
          </form>
        </section>
      </div>

      <section>
        <div className="row-between" style={{ marginBottom: "0.75rem" }}>
          <h3>Tickets ({visibleTickets.length})</h3>
          <div className="row">
            <label
              htmlFor="ticket-queue-filter"
              style={{ margin: 0, fontWeight: 500, fontSize: "0.85rem" }}
            >
              Queue
            </label>
            <select
              id="ticket-queue-filter"
              style={{ width: "auto", margin: 0 }}
              value={queueFilter}
              onChange={(e) => setQueueFilter(e.target.value)}
            >
              <option value="all">All queues</option>
              {queues.map((q) => (
                <option key={q} value={q}>
                  {q}
                </option>
              ))}
            </select>
          </div>
        </div>

        {visibleTickets.length === 0 ? (
          <EmptyState
            title="No tickets yet"
            detail="Submitted tickets will appear here with their assigned support queue and status."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Queue</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visibleTickets.map((t) => (
                  <tr key={t.id}>
                    <td className="mono">{t.id}</td>
                    <td>{t.title}</td>
                    <td>
                      <Badge tone={t.category === "needs_review" ? "warn" : "brand"}>
                        {t.category}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={t.status === "open" ? "teal" : "good"}>{t.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
