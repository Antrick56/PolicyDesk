import { AskHistoryEntry, AskWorkspace } from "../components/AskWorkspace";
import { Badge, PageHeader } from "../components/Common";

export function AskPage({
  initialQuestion,
  history,
  onAskRecorded,
  onOpenHelpdesk,
}: {
  initialQuestion: string;
  history: AskHistoryEntry[];
  onAskRecorded: (entry: AskHistoryEntry) => void;
  onOpenHelpdesk: () => void;
}) {
  return (
    <>
      <PageHeader
        title="Ask PolicyDesk"
        subtitle="Query approved corporate and department documents with source-verified citations."
      />

      <AskWorkspace
        inputId="question"
        initialQuestion={initialQuestion}
        onAskRecorded={onAskRecorded}
        onOpenHelpdesk={onOpenHelpdesk}
      />

      <section>
        <div className="row-between" style={{ marginBottom: "0.5rem" }}>
          <h3>Session Question History</h3>
          <Badge>{history.length} in current browser session</Badge>
        </div>
        <p className="note">
          Persistent cross-session chat history is excluded from version 1. Entries below stay only
          in your browser tab until sign-out or refresh.
        </p>
        {history.length === 0 ? (
          <p className="note" style={{ marginBottom: 0 }}>
            No questions asked in this session yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Question</th>
                  <th>Status</th>
                  <th>Citations</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item, idx) => (
                  <tr key={`${item.answer.interaction_id}-${idx}`}>
                    <td>{item.question}</td>
                    <td>
                      <Badge
                        tone={
                          item.answer.status === "answered"
                            ? "good"
                            : item.answer.status === "blocked"
                              ? "bad"
                              : "warn"
                        }
                      >
                        {item.answer.status}
                      </Badge>
                    </td>
                    <td>
                      {item.answer.citations.length > 0
                        ? item.answer.citations.map((c) => `${c.title} (${c.section})`).join("; ")
                        : "—"}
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
