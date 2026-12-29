# PolicyDesk

[![CI](https://github.com/Antrick56/PolicyDesk/actions/workflows/ci.yml/badge.svg)](https://github.com/Antrick56/PolicyDesk/actions/workflows/ci.yml)
![Python 3.13+](https://img.shields.io/badge/python-3.13%2B-3776AB?logo=python&logoColor=white)
![React 19 + TypeScript](https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)

**PolicyDesk** is a multi-tenant, access-controlled corporate policy Q&A and helpdesk platform. Employees query approved company policies and receive source-cited answers grounded strictly in documents they are permitted to read, while a bounded helpdesk assistant drafts support tickets and creates them only after explicit human confirmation.

> **Disclaimer:** All organisations, employees, and policy documents included in `data/` are fictional demonstration data.

---

## Table of Contents

- [Core Capabilities](#core-capabilities)
- [System Architecture](#system-architecture)
- [Repository Structure](#repository-structure)
- [Quickstart (Local, No API Key Required)](#quickstart-local-no-api-key-required)
- [Demo Accounts](#demo-accounts)
- [Configuring Live AI Providers](#configuring-live-ai-providers)
- [Running with Docker Compose](#running-with-docker-compose)
- [MCP Server Integration (Read-Only)](#mcp-server-integration-read-only)
- [API Endpoints](#api-endpoints)
- [Quality Gates & Verification](#quality-gates--verification)
- [Documentation Index](#documentation-index)
- [Known Version 1 Limits](#known-version-1-limits)

---

## Core Capabilities

- **Access-Controlled Hybrid RAG (`FR-02`, `FR-03`, `FR-04`):** Filters chunks in SQL by `tenant_id` and `readable_departments()` *before* BM25 + vector cosine Reciprocal Rank Fusion (`app/retrieval.py`), returning `not_found` without invoking an LLM when no passage clears the relevance gate.
- **Layered AI Safety & Privacy (`NFR-AI-02`, `NFR-AI-03`, `NFR-PRV-01`):** Masks emails, PANs, 12-digit ID numbers, and Indian phone numbers (`app/privacy.py`), screens known prompt injections, isolates `<source>`/`<question>` delimiters, blocks leaked canary markers/URLs/HTML in model replies, and degrades gracefully to permitted policy excerpts when budgets exhaust or providers fail.
- **Tenant-Isolated Caching & Cost Budgets (`NFR-SEC-02`, `NFR-PERF-02`, `NFR-COST-01`):** Keys an in-memory LRU/TTL cache (`app/cache.py`) on `(tenant_id, is_admin, sorted(readable_departments), question, corpus_version, PROMPT_VERSION, model.name)` and enforces monthly organisation token limits (`app/cost.py`).
- **Bounded Helpdesk Agent & Classic ML Triage (`FR-05`, `FR-06`, `NFR-AI-04`, `NFR-SEC-09`):** Restricts tool use to a 3-tool allowlist with strict Pydantic schemas, 4-step / 6,000-token caps, single-use 5-minute approval tokens (`app/agent.py`), idempotent ticket creation (`app/tickets.py`), and a SHA-256-verified character n-gram TF-IDF + Logistic Regression ticket router (`app/ml/triage.py`).
- **Hardened Web Gateway & Auth (`FR-01`, `NFR-SEC-03..08`):** Uses salted `scrypt` password hashes, 5-failure 15-minute lockouts, 30-minute `HttpOnly` `SameSite=Strict` HS256 JWT cookies (`app/security.py`), CSRF `X-Requested-With: policydesk` checks, bounded token-bucket rate limiting, CSP/security headers, and request-ID JSON logs (`app/main.py`).
- **Privacy Rights & Tamper-Evident Audit Chain (`FR-10`, `FR-12`, `FR-13`, `NFR-PRV-02`):** Provides self-service JSON export and erasure (`app/retention.py`) that wipes personal text while preserving monthly token totals, plus a 90-day text purge script (`scripts/purge.py`) and SHA-256 hash-chained `audit_log` (`app/repo.py`).
- **Read-Only MCP Server & Async Worker (`FR-11`, `FR-14`):** Exposes user-scoped read-only `search_documents` and `list_my_tickets` tools over `stdio` (`app/mcp_server.py`) and processes queued document ingestion jobs asynchronously (`app/worker.py`, `app/jobs.py`).
- **Accessible React Workspace (`NFR-ACC-01`):** Multi-page React 19 + TypeScript portal (`web/`) bundled with esbuild, passing automated WCAG contrast (`>= 4.5:1`), label association, and focus-visibility checks (`scripts/ui_check.py`).

---

## System Architecture

PolicyDesk is implemented as a **modular monolith** following **Ports & Adapters** (`app/domain.py` and `app/ports.py` have zero web/database dependencies), paired with a background ingestion worker and an optional read-only MCP stdio process.

```mermaid
flowchart LR
  subgraph Client["Untrusted Client Boundary"]
    UI["React SPA\n(web/dist)"]
    MCPClient["AI Assistant Host\n(MCP Client)"]
  end

  subgraph Server["Server / Host Boundary"]
    API["Starlette Gateway & APIs\n(app/main.py, app/api/*)"]
    Mem["In-Process State\n(TTLCache & RateLimiter)"]
    RAG["RagService + Guardrails\n(app/rag.py, app/guardrails.py)"]
    Agent["AgentService + Triage\n(app/agent.py, app/ml/triage.py)"]
    Worker["Background Worker\n(app/worker.py)"]
    MCP["MCP Server\n(app/mcp_server.py, stdio)"]
    DB[("SQLite WAL DB\n(var/policydesk.db)")]
  end

  subgraph External["External Providers (Optional)"]
    LLM["Chat Model API\n(Gemini / OpenAI-compatible)"]
    EMB["Embedding API\n(Gemini / Offline HashingEmbedder)"]
  end

  UI -->|"HttpOnly Cookie + CSRF"| API
  MCPClient <-->|"MCP stdio (MCP_USER_EMAIL)"| MCP
  API --> Mem
  API --> RAG
  API --> Agent
  RAG -->|"tenant_id + dept SQL filter"| DB
  Agent -->|"pending_actions + tickets"| DB
  Worker -->|"Claim jobs & write chunks"| DB
  MCP -->|"Read-only user-scoped SQL"| DB
  RAG -->|"Masked query + allowed chunks"| LLM
  RAG -->|"Masked query embedding"| EMB
  Worker -->|"Chunk embeddings"| EMB
```

See [docs/architecture.md](docs/architecture.md) and [Architecture Decision Records (ADRs 0001–0008)](docs/adr/) for C4 diagrams, trust boundaries, PostgreSQL Row Level Security ([`db/postgres/schema_rls.sql`](db/postgres/schema_rls.sql)), and staged scaling triggers.

---

## Repository Structure

```text
policydesk/
├── app/                      # Core Python application (modular monolith)
│   ├── api/                  # Starlette HTTP route modules (auto-discovered)
│   ├── migrations/           # Forward SQL schema migrations (001_init.sql)
│   ├── ml/                   # Ticket triage training, model card hash check, inference
│   ├── main.py               # App factory, Gateway middleware, static bundle mount
│   ├── services.py           # Composition root wiring DB, providers, cache, limiters
│   ├── rag.py                # Retrieval, caching, budget, guardrails, ledger logging
│   ├── agent.py              # Bounded tool-calling agent + human approval flow
│   ├── retention.py          # User data export, erasure, and 90-day text purge
│   ├── mcp_server.py         # Read-only MCP stdio server bound to MCP_USER_EMAIL
│   └── worker.py             # Background queue consumer for async document ingestion
├── data/                     # Fictional demo policies, golden eval set, ticket CSVs
├── db/postgres/              # PostgreSQL Row Level Security schema & isolation test
├── deploy/                   # Container startup script, Prometheus config & alert rules
├── docs/                     # MRD, PRD, C4 architecture, ADRs, threat model, runbook
├── scripts/                  # Seed, ML training, eval gate, traceability, backup, lab CLI
├── tests/                    # Requirement-mapped pytest suite (136 tests)
├── web/                      # React 19 + TypeScript + esbuild SPA source & dist/
├── .github/                  # CI workflow, Dependabot, PR & issue templates
├── Dockerfile                # Multi-stage non-root runtime image (Node 22 + Python 3.13)
├── docker-compose.yml        # Local production-like stack (app + worker + Prometheus)
└── render.yaml               # Render deployment blueprint
```

---

## Quickstart (Local, No API Key Required)

By default (`LLM_PROVIDER=offline`, `EMBEDDING_PROVIDER=offline`), PolicyDesk runs locally with zero external API keys or network calls.

### Windows (PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python -m scripts.seed
python -m scripts.train_triage
cd web; npm install; npm run build; cd ..
uvicorn app.main:create_app --factory --reload
```

### macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
python -m scripts.seed
python -m scripts.train_triage
cd web && npm install && npm run build && cd ..
uvicorn app.main:create_app --factory --reload
```

- Open `http://127.0.0.1:8000` in your browser.
- If Node.js is unavailable, skip the `web` build step—a prebuilt bundle is included in `web/dist/`.
- To process asynchronous ingestion jobs submitted from **Policy Management**, run the background worker in a second terminal:
  ```bash
  python -m app.worker
  ```

---

## Demo Accounts

Seeded by `python -m scripts.seed` (all demo accounts share the default development password **`Demo-pass-123`**, overrideable via `DEMO_PASSWORD` before seeding):

| Email | Organisation (`tenant_id`) | Role | Readable Departments |
| --- | --- | --- | --- |
| `asha@acme.example` | `acme` | `employee` | `general`, `engineering` |
| `farid@acme.example` | `acme` | `employee` | `general`, `finance` |
| `sunita@acme.example` | `acme` | `support` | `general`, `it` (+ all org tickets) |
| `admin@acme.example` | `acme` | `admin` | All `acme` departments + Admin Ops/Audit |
| `gita@globex.example` | `globex` | `employee` | `general` (`globex` tenant only) |

---

## Configuring Live AI Providers

1. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
2. Generate a random `SECRET_KEY` (required `32+` characters when `APP_ENV=prod`):
   ```bash
   python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```
3. Configure one provider choice in `.env`:
   - **Google Gemini:** Set `LLM_PROVIDER=gemini`, `EMBEDDING_PROVIDER=gemini`, `LLM_API_KEY`, and `LLM_MODEL` (`gemini-3.5-flash-lite`).
   - **OpenAI-compatible (e.g., Groq):** Set `LLM_PROVIDER=openai`, `LLM_API_URL`, `LLM_API_KEY`, and `LLM_MODEL`.
4. Re-run `python -m scripts.seed` after changing `EMBEDDING_PROVIDER` (embeddings store `embed_model` per vector), then verify with `python -m scripts.evaluate`.

> **Privacy note:** Only use fictional/non-personal data when evaluating against free external model tiers.

---

## Running with Docker Compose

Create a `.env` file defining `SECRET_KEY`, `DEMO_PASSWORD`, and `METRICS_TOKEN`, then start the full stack (`app`, `worker`, and `prometheus`):

```bash
docker compose up --build
```

- PolicyDesk web & API: `http://127.0.0.1:8000`
- Prometheus UI: `http://127.0.0.1:9090` (scraping `/metrics` using `METRICS_TOKEN`)

---

## MCP Server Integration (Read-Only)

PolicyDesk provides a local `stdio` MCP server (`app.mcp_server`) offering `search_documents` and `list_my_tickets` scoped to the user configured in `MCP_USER_EMAIL`:

- Antigravity config template: [docs/mcp/antigravity-mcp_config.json](docs/mcp/antigravity-mcp_config.json)
- VS Code config template: [docs/mcp/vscode-mcp.json](docs/mcp/vscode-mcp.json)
- Smoke check:
  ```bash
  python -m scripts.mcp_check
  ```

---

## API Endpoints

| Area | Endpoint | Auth / Role |
| --- | --- | --- |
| Auth | `POST /api/login`, `POST /api/logout`, `GET /api/me` | Public login; authenticated session |
| Policy Q&A | `POST /api/ask`, `POST /api/feedback`, `GET /api/documents` | Authenticated user (tenant + dept scoped) |
| Helpdesk | `POST /api/agent`, `POST /api/agent/confirm`, `GET /api/tickets`, `POST /api/tickets` | Authenticated user (`support`/`admin` see org tickets) |
| Privacy | `GET /api/me/data`, `DELETE /api/me/data` | Authenticated user (own data export & erasure) |
| Admin | `POST /api/documents`, `POST /api/admin/ingest-jobs`, `GET /api/admin/jobs/{id}`, `GET /api/admin/audit`, `GET /api/admin/ops` | `admin` role required |
| Health & Ops | `GET /healthz`, `GET /readyz`, `GET /metrics` | Public liveness/readiness; Bearer `METRICS_TOKEN` for `/metrics` |

All non-safe cookie-authenticated requests require `X-Requested-With: policydesk`.

---

## Quality Gates & Verification

Run the full CI and operational verification suite locally:

```bash
ruff check . && ruff format --check . && mypy
python -m pytest
python -m scripts.evaluate
python -m scripts.trace_matrix
python -m scripts.secret_scan
python -m scripts.ui_check
cd web && npm run typecheck && npm run build && cd ..
```

Additional operational & lab scripts:

```bash
python -m scripts.backup           # Consistent SQLite backup + temp restore integrity drill
python -m scripts.purge --days 90  # Erase masked question text older than 90 days
python -m scripts.capacity         # Workload & Little's Law concurrency estimate
python -m scripts.pricing          # Unit economics & 70% gross margin pricing scenarios
python -m scripts.bench_retrieval  # Benchmark linear search latency at 100 / 1,000 / 10,000 chunks
python -m scripts.load_test        # Concurrent HTTP load test against a running server
python -m scripts.lab check 20     # Run a specific daily lab test suite (days 4, 6..20)
```

### Observed Verification Snapshot (`offline` mode)

- **`pytest`:** `136 passed` (`tests/`)
- **`ruff` & `mypy`:** `All checks passed!`, `120 files already formatted`, `0` mypy issues across `59` source files
- **`scripts.evaluate`:** `RELEASE GATE: PASS` (`50` golden cases, `1.0` status/citation/fact/hostile-block accuracy, `0` access leaks, `16.4 ms` p95)
- **`scripts.trace_matrix`:** `57` PRD requirements (`50` verified by automated tests, `7` by benchmark/load test/review/drill/pipeline; `0` missing)
- **Triage Model (`var/model/model_card.json`):** `0.775` accuracy and `0.771` macro F1 on `40` hand-written holdout tickets (gate `>= 0.75`)
- **Backup Drill (`scripts.backup`):** `integrity_ok: True`, `audit_chain_intact: True` in `0.015 s`
- **Load Test (`scripts.load_test`, `OFFLINE_DELAY_MS=800`, 300 reqs):** `40.1 req/s` ceiling (`p95 2557 ms` unique, `p95 2516 ms` warm cache at concurrency `100`)

---

## Documentation Index

Browse the complete documentation hub in **[docs/README.md](docs/README.md)**, including:

- **Product & Governance:** [MRD](docs/MRD.md) · [PRD](docs/PRD.md) · [Operating Guidelines](docs/POLICYDESK_OPERATING_GUIDELINES.md) · [AI Assistant Rules](AGENTS.md)
- **Architecture & Decisions:** [Architecture (C4)](docs/architecture.md) · [ADRs (0001–0008)](docs/adr/) · [PostgreSQL RLS Blueprint](db/postgres/schema_rls.sql)
- **Security, Ops & Readiness:** [Threat Model](docs/threat-model.md) · [Incident Runbook](docs/runbook.md) · [Capacity & Pricing](docs/capacity-and-pricing.md) · [Production Readiness Checklist](docs/checklist.md)
- **Legal & Privacy Drafts:** [Privacy Notice Draft](docs/privacy-policy-template.md) · [Terms of Use Draft](docs/terms-template.md)
- **Community & Governance:** [Contributing Guide](CONTRIBUTING.md) · [Security Policy](SECURITY.md) · [Changelog](CHANGELOG.md)

---

## Known Version 1 Limits

- No SSO / MFA (uses local `scrypt` + 30-minute HS256 JWT sessions).
- Single-node SQLite persistence with in-memory per-process `TTLCache` and `RateLimiter` (move to PostgreSQL `pgvector` + RLS and Redis before running multiple web replicas or exceeding ~5,000 chunks).
- Non-streaming responses (`ADR 5`: answers are validated in full before display).
- Classic ticket triage model was trained on synthetic/generated ticket text and requires retraining and a fresh real-world evaluation split before production routing.
- `scripts.purge` and `scripts.backup` require host scheduling (cron/systemd/Render job) in production.
