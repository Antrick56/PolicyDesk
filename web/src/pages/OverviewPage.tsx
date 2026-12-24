import { useCallback, useEffect, useState } from "react";
import { DocumentMeta, MyDataExport, Ticket, User, api } from "../api";
import { AskHistoryEntry, AskWorkspace } from "../components/AskWorkspace";
import {
  Badge,
  EmptyState,
  KpiCard,
  PageHeader,
  Problem,
  formatDepartment,
} from "../components/Common";
import { PageId } from "../components/Layout";
import { useAction } from "../hooks/useAction";

export function OverviewPage({
  user,
  onNavigate,
  onAskRecorded,
}: {
  user: User;
  onNavigate: (page: PageId) => void;
  onAskRecorded: (entry: AskHistoryEntry) => void;
}) {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [myData, setMyData] = useState<MyDataExport | null>(null);
  const { error, run } = useAction();

  const load = useCallback(
    () =>
      run(async () => {
        const [docRes, ticketRes, dataRes] = await Promise.all([
          api.documents(),
          api.tickets(),
          api.exportData(),
        ]);
        setDocs(docRes.documents);
        setTickets(ticketRes.tickets);
        setMyData(dataRes);
      }),
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  const deptDocs = docs.filter((d) => d.department !== "general");
  const openTickets = tickets.filter((t) => t.status === "open");

  return (
    <>
      <PageHeader
        title="Employee Governance Overview"
        subtitle={`Signed in as ${user.email} (${user.role}). Showing policy records and support items permitted for your account.`}
        actions={
          <button type="button" className="quiet" onClick={() => onNavigate("library")}>
            Browse Policy Library
          </button>
        }
      />

      <Problem text={error} />

      <div className="grid-4">
        <KpiCard
          label="Readable Policies"
          value={docs.length}
          sub={`${deptDocs.length} department-specific`}
        />
        <KpiCard
          label="Visible Tickets"
          value={tickets.length}
          sub={`${openTickets.length} currently open`}
        />
        <KpiCard
          label="Recorded Questions"
          value={myData ? myData.questions.length : "—"}
          sub="Stored under your account"
        />
        <KpiCard
          label="Department Scope"
          value={user.role === "admin" ? "All" : user.departments.length + 1}
          sub={user.role === "admin" ? "Organisation-wide" : ["general", ...user.departments].join(", ")}
        />
      </div>

      <AskWorkspace
        inputId="overview-question"
        onAskRecorded={onAskRecorded}
        onOpenHelpdesk={() => onNavigate("help")}
      />

      <div className="grid-2">
        <section>
          <div className="row-between" style={{ marginBottom: "0.6rem" }}>
            <h3>Readable Policy Catalogue</h3>
            <button type="button" className="quiet sm" onClick={() => onNavigate("library")}>
              View all
            </button>
          </div>
          {docs.length === 0 ? (
            <EmptyState
              title="No policies found"
              detail="No general or department policy documents are currently stored for your organisation."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Policy</th>
                    <th>Department</th>
                    <th>Ver.</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.slice(0, 5).map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <strong>{doc.title}</strong>
                        <div className="note mono">{doc.id}</div>
                      </td>
                      <td>
                        <Badge tone={doc.department === "general" ? "brand" : "teal"}>
                          {formatDepartment(doc.department)}
                        </Badge>
                      </td>
                      <td>v{doc.version}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section>
          <div className="row-between" style={{ marginBottom: "0.6rem" }}>
            <h3>Recent Helpdesk Requests</h3>
            <button type="button" className="quiet sm" onClick={() => onNavigate("help")}>
              Open Helpdesk
            </button>
          </div>
          {tickets.length === 0 ? (
            <EmptyState
              title="No support tickets"
              detail="Questions that cannot be answered by policy documents can be escalated through Helpdesk."
              action={
                <button type="button" className="quiet sm" onClick={() => onNavigate("help")}>
                  Go to Helpdesk
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Queue</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.slice(0, 5).map((t) => (
                    <tr key={t.id}>
                      <td className="mono">{t.id}</td>
                      <td>{t.title}</td>
                      <td>{t.category}</td>
                      <td>
                        <Badge tone={t.status === "open" ? "warn" : "good"}>{t.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section>
        <div className="row-between" style={{ marginBottom: "0.35rem" }}>
          <h3>Compliance Notices &amp; Acknowledgements</h3>
          <Badge>Phase E Roadmap</Badge>
        </div>
        <p className="note" style={{ marginBottom: 0 }}>
          Policy acknowledgement tracking and mandatory compliance campaigns are planned backend
          enhancements and are not active in this version. Use{" "}
          <button type="button" className="quiet sm" onClick={() => onNavigate("ack")}>
            My Compliance
          </button>{" "}
          to review the planned governance scope.
        </p>
      </section>
    </>
  );
}
