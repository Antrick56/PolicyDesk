# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.0.x` (`main`) | Yes |

---

## Security Architecture Highlights

PolicyDesk is built with layered controls documented in [`docs/threat-model.md`](docs/threat-model.md):

- **Authentication & Sessions (`app/security.py`):** Salted `scrypt` password hashing (`N=2^14, r=8, p=1`), timing-equalized unknown-email handling, 5-attempt / 15-minute account lockouts, 30-minute `HttpOnly` `SameSite=Strict` HS256 JWT cookies, and startup refusal of weak/missing `SECRET_KEY` in production (`APP_ENV=prod`).
- **Tenant & Department Isolation (`app/repo.py`, `app/cache.py`):** SQLite queries filter by `tenant_id` and `readable_departments()` *before* hybrid search ranking, cache keys include tenant/role/department access rights, and [`db/postgres/schema_rls.sql`](db/postgres/schema_rls.sql) provides `FORCE ROW LEVEL SECURITY` for PostgreSQL deployments.
- **Web Gateway Hardening (`app/main.py`):** Enforces `Content-Length`/body byte limits (`413`), `X-Requested-With: policydesk` CSRF protection (`403`), bounded token-bucket rate limits (`429`), strict CSP/nosniff/no-referrer headers, `Cache-Control: no-store` on `/api/*`, and sanitized JSON error responses carrying only `request_id`.
- **AI & ML Safety (`app/guardrails.py`, `app/privacy.py`, `app/agent.py`, `app/ml/triage.py`):** Masks common PII patterns, screens known prompt injections, validates answer citations and rejects URLs/Markdown images/HTML/canary leaks, binds agent writes to single-use 5-minute approval tokens, and verifies `triage.joblib` SHA-256 against `model_card.json` before `joblib.load`.
- **Tamper-Evident Audit & Data Retention (`app/repo.py`, `app/retention.py`):** Maintains a SHA-256 hash chain on `audit_log` and erases personal question/ticket text while keeping non-identifying monthly token budgets intact.

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities in public GitHub issues.**

1. Open a private security advisory on GitHub (**Security -> Advisories -> Report a vulnerability**) or contact the repository owner privately (`@Antrick56`).
2. Include reproduction steps, affected files/endpoints, and potential impact.
3. For live incident handling (compromised keys, unsafe answers, or budget spikes), follow [`docs/runbook.md`](docs/runbook.md) (`R1`–`R7`).
