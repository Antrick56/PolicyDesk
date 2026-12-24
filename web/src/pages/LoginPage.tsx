import { FormEvent, useState } from "react";
import { User, api } from "../api";
import { Badge, Problem } from "../components/Common";
import { useAction } from "../hooks/useAction";

export function LoginPage({ onDone }: { onDone: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => onDone((await api.login(email, password)).user));
  };

  return (
    <div className="login-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <h1>PolicyDesk</h1>
          <span className="topbar-org">Governance Portal</span>
        </div>
      </header>
      <main className="login-main">
        <div className="login-card">
          <div className="row-between" style={{ marginBottom: "0.6rem" }}>
            <h2>Sign in</h2>
            <Badge tone="brand">Internal Portal</Badge>
          </div>
          <p className="note">
            Access company policies, compliance guidance, and helpdesk support using your
            organisation credentials.
          </p>
          <form onSubmit={submit}>
            <label htmlFor="email">Work email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="submit" disabled={busy} style={{ width: "100%" }}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>
          <div style={{ marginTop: "0.85rem" }}>
            <Problem text={error} />
          </div>
          <p className="note" style={{ marginTop: "0.9rem", marginBottom: 0 }}>
            Security notice: Sessions expire 30 minutes after sign-in. Accounts lock temporarily
            after five failed sign-in attempts. One necessary session cookie is used.
          </p>
        </div>
      </main>
      <footer className="portal-footer">
        PolicyDesk Enterprise Governance &amp; Policy Portal — Fictional demonstration data.
      </footer>
    </div>
  );
}
