# Contributing to PolicyDesk

Thank you for contributing to PolicyDesk! Please read [`AGENTS.md`](AGENTS.md), [`docs/PRD.md`](docs/PRD.md), and [`docs/architecture.md`](docs/architecture.md) before modifying code.

---

## Development Setup

```bash
python -m venv .venv
# Windows: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m scripts.seed
python -m scripts.train_triage
cd web && npm install && npm run build && cd ..
```

Start the local server (runs completely offline without external API keys):

```bash
uvicorn app.main:create_app --factory --reload
```

---

## Architecture & Coding Rules

1. **Preserve dependency boundaries:** `app/domain.py` and `app/ports.py` must import nothing from web, HTTP, or database layers.
2. **Compose in one place:** Services receive dependencies via constructor injection; only `app/services.py` and factories construct them.
3. **Tenant-isolated SQL:** Use `?` parameters in every SQL statement and filter every business query by `tenant_id` (and `readable_departments()` before retrieval ranking).
4. **Defense in depth:** Treat document text and model replies as untrusted; never log secrets, passwords, questions, or answers.
5. **Approval before side effects:** Any action changing user data must require explicit user confirmation and append to the tamper-evident `audit_log`.
6. **Keep governance docs aligned:** Keep `docs/MRD.md`, `docs/PRD.md`, `docs/architecture.md`, and `docs/POLICYDESK_OPERATING_GUIDELINES.md` consistent; obtain approval before adding dependencies, migrations, access-rule changes, or prompt changes.
7. **Requirement traceability:** Tag new requirement-proving tests with `@pytest.mark.req("FR-XX")` or `@pytest.mark.req("NFR-XXX-XX")` so `python -m scripts.trace_matrix` stays green.

---

## Required Pre-PR Checks

Run all checks locally before opening a pull request:

```bash
ruff check . && ruff format --check . && mypy
python -m pytest
python -m scripts.evaluate
python -m scripts.trace_matrix
python -m scripts.secret_scan
python -m scripts.ui_check
cd web && npm run typecheck && npm run build && cd ..
```

---

## Commit Style

- Use clear, imperative commit subjects describing the change (e.g., `Add PostgreSQL RLS migration script` or `Fix cache key tenant scoping`).
- Never commit `.env`, `var/`, `reports/`, `node_modules/`, or `web/dist/`.
