import { FormEvent, useEffect, useState } from "react";
import { Answer, api } from "../api";
import { useAction } from "../hooks/useAction";
import { Badge, Problem } from "./Common";

export type AskHistoryEntry = {
  question: string;
  answer: Answer;
};

const STATUS_TEXT: Record<Answer["status"], string> = {
  answered: "Answer",
  not_found: "Not found",
  blocked: "Not allowed",
  degraded: "Limited answer",
};

const STATUS_TONE: Record<Answer["status"], "good" | "warn" | "bad" | "teal"> = {
  answered: "good",
  not_found: "warn",
  blocked: "bad",
  degraded: "teal",
};

const SUGGESTED_QUESTIONS = [
  "How many days of annual leave do I get?",
  "How long must a password be?",
  "What is the hotel limit per night?",
  "What is the remote work policy?",
];

export function AskWorkspace({
  initialQuestion = "",
  onAskRecorded,
  onOpenHelpdesk,
  inputId = "question",
}: {
  initialQuestion?: string;
  onAskRecorded?: (entry: AskHistoryEntry) => void;
  onOpenHelpdesk?: () => void;
  inputId?: string;
}) {
  const [question, setQuestion] = useState(initialQuestion);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [voted, setVoted] = useState(false);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (initialQuestion) {
      setQuestion(initialQuestion);
    }
  }, [initialQuestion]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAnswer(null);
    setVoted(false);
    run(async () => {
      const result = await api.ask(question);
      setAnswer(result);
      onAskRecorded?.({ question, answer: result });
    });
  };

  const vote = (rating: 1 | -1) =>
    run(async () => {
      await api.feedback(answer!.interaction_id, rating);
      setVoted(true);
    });

  return (
    <>
      <section>
        <div className="row-between" style={{ marginBottom: "0.4rem" }}>
          <h2>Ask about company policy</h2>
          <Badge tone="teal">AI Assistant · Cited Only</Badge>
        </div>
        <form onSubmit={submit}>
          <label htmlFor={inputId}>Your question</label>
          <input
            id={inputId}
            required
            maxLength={500}
            placeholder="e.g., How many days of annual leave do employees receive?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <div className="row">
            <button type="submit" disabled={busy}>
              {busy ? "Searching..." : "Ask"}
            </button>
          </div>
        </form>

        <div className="prompt-chips" style={{ marginTop: "0.75rem" }}>
          {SUGGESTED_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              className="chip-btn"
              onClick={() => setQuestion(sample)}
            >
              {sample}
            </button>
          ))}
        </div>

        <p className="note" style={{ marginBottom: 0 }}>
          AI-generated explanations are grounded only in policies you are authorised to read and do
          not replace official HR approval. Verify citations before acting. Do not enter personal
          details.
        </p>
        <div style={{ marginTop: "0.6rem" }}>
          <Problem text={error} />
        </div>
      </section>

      <div aria-live="polite">
        {answer && (
          <section>
            <div className="row-between" style={{ marginBottom: "0.6rem" }}>
              <h3>{STATUS_TEXT[answer.status]}</h3>
              <div className="row">
                <Badge tone={STATUS_TONE[answer.status]}>
                  {answer.status === "answered"
                    ? "AI Summary (Verify Source)"
                    : STATUS_TEXT[answer.status]}
                </Badge>
                {answer.cached && <Badge tone="brand">Cached</Badge>}
              </div>
            </div>

            <p className="answer">{answer.text}</p>

            {answer.citations.length > 0 && (
              <>
                <h4 style={{ marginTop: "0.75rem", marginBottom: "0.35rem" }}>Sources</h4>
                <ul className="citation-list">
                  {answer.citations.map((c) => (
                    <li key={c.number} className="citation-card">
                      <div>
                        <strong>
                          [{c.number}] {c.title}: {c.section}
                        </strong>
                      </div>
                      <div className="note mono" style={{ marginTop: "0.15rem" }}>
                        Document ID: {c.doc_id}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {answer.status === "not_found" && onOpenHelpdesk && (
              <div className="banner warn" style={{ marginTop: "0.75rem" }}>
                <strong>Need human assistance?</strong> No matching authorised policy covered this
                question.{" "}
                <button type="button" className="quiet sm" onClick={onOpenHelpdesk}>
                  Raise a Helpdesk ticket
                </button>
              </div>
            )}

            {voted ? (
              <p className="good" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
                Thank you for the feedback.
              </p>
            ) : (
              <div className="row" style={{ marginTop: "0.75rem" }}>
                <span className="note">Was this useful?</span>
                <button
                  type="button"
                  className="quiet sm"
                  disabled={busy}
                  onClick={() => vote(1)}
                >
                  Yes
                </button>
                <button
                  type="button"
                  className="quiet sm"
                  disabled={busy}
                  onClick={() => vote(-1)}
                >
                  No
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
