import { useCallback, useEffect, useState } from "react";
import { MyDataExport, api } from "../api";
import {
  Badge,
  EmptyState,
  PageHeader,
  Problem,
  formatTimestamp,
} from "../components/Common";
import { useAction } from "../hooks/useAction";

export function MyDataPage() {
  const [data, setData] = useState<MyDataExport | null>(null);
  const [message, setMessage] = useState("");
  const { busy, error, run } = useAction();

  const load = useCallback(
    () =>
      run(async () => {
        setData(await api.exportData());
      }),
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  const download = () =>
    run(async () => {
      const exported = await api.exportData();
      setData(exported);
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "my-policydesk-data.json";
      link.click();
      URL.revokeObjectURL(link.href);
      setMessage("Your data was downloaded.");
    });

  const erase = () => {
    if (!window.confirm("Erase the text of your questions and tickets? This is permanent.")) {
      return;
    }
    run(async () => {
      const done = await api.eraseData();
      setMessage(`Erased ${done.questions} questions and ${done.tickets} tickets.`);
      setData(await api.exportData());
    });
  };

  return (
    <>
      <PageHeader
        title="My data"
        subtitle="Inspect, download, or permanently erase personal question and ticket text held under your account."
        actions={
          <div className="row">
            <button type="button" onClick={download} disabled={busy}>
              Download my data
            </button>
            <button type="button" className="danger" onClick={erase} disabled={busy}>
              Erase my data
            </button>
          </div>
        }
      />

      <Problem text={error} />
      {message && (
        <div className="banner good" role="status">
          {message}
        </div>
      )}

      <div className="banner info">
        <strong>Privacy &amp; cookie notice:</strong> PolicyDesk uses one strictly necessary sign-in
        cookie and zero tracking cookies. Masked question text is automatically purged after 90
        days, while aggregate monthly token counts are retained for budget integrity.
      </div>

      {data && (
        <>
          <section>
            <h3>Account Profile</h3>
            <div className="grid-3">
              <div>
                <div className="note">Work email</div>
                <div>
                  <strong>{data.profile.email}</strong>
                </div>
              </div>
              <div>
                <div className="note">Role</div>
                <div>
                  <Badge tone="brand">{data.profile.role}</Badge>
                </div>
              </div>
              <div>
                <div className="note">Departments</div>
                <div>
                  {data.profile.departments.length > 0
                    ? data.profile.departments.join(", ")
                    : "general only"}
                </div>
              </div>
            </div>
          </section>

          <div className="grid-2">
            <section>
              <h3>Question History ({data.questions.length})</h3>
              {data.questions.length === 0 ? (
                <EmptyState
                  title="No stored questions"
                  detail="Your active masked questions will appear here."
                />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Masked Question</th>
                        <th>Status</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.questions.map((q, i) => (
                        <tr key={`${q.created_at}-${i}`}>
                          <td>{q.question_masked}</td>
                          <td>
                            <Badge>{q.status}</Badge>
                          </td>
                          <td className="note">{formatTimestamp(q.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section>
              <h3>Personal Tickets ({data.tickets.length})</h3>
              {data.tickets.length === 0 ? (
                <EmptyState
                  title="No tickets stored"
                  detail="Tickets created under your user account appear here."
                />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Title</th>
                        <th>Details</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.tickets.map((t) => (
                        <tr key={t.id}>
                          <td className="mono">{t.id}</td>
                          <td>{t.title}</td>
                          <td>{t.body}</td>
                          <td>
                            <Badge>{t.status}</Badge>
                          </td>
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
