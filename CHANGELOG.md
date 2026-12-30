# Changelog

All notable engineering milestones in **PolicyDesk 1.0** follow the project build log (Days 1–21).

---

## [1.0.0] — PolicyDesk 1.0 Build Milestones

### Day 21 — Monitoring, Observability & AI Quality Gate
- Rebuilt `app/observability.py` (`JsonFormatter`, `request_id_var`, `setup_logging`, `Metrics` Prometheus exporter) and `app/api/ops.py` (constant-time `METRICS_TOKEN` protection and tenant-scoped `/api/admin/ops`).
- Expanded `data/evals/golden.jsonl` by 5 new evaluation cases (`G51`–`G55`, `55` total) passing `scripts.evaluate` with `1.0` accuracy and `0` access leaks.
- Documented intentional break verification and SRE/AI-quality drill notes in `docs/day21-monitoring-and-ai-quality.md`.

### Day 20 — Scalability, Background Jobs & Load Testing (`4045cba`)
- Rebuilt `app/jobs.py` (`JobQueue` deduplication, atomic `BEGIN IMMEDIATE` `claim()`, exponential retry backoff, dead-lettering, and `300 s` stale job recovery) and `app/worker.py`.
- Executed `scripts/load_test.py` (`300` requests, `OFFLINE_DELAY_MS=800`) across concurrencies `10`, `40`, and `100` (`40.1 req/s` thread-pool ceiling, `p95 2557 ms` unique, `p95 2516 ms` warm cache) and documented results and scaling/consistency drills in `docs/day20-scalability-and-performance.md`.
- Updated `docs/checklist.md` (`Scale`) with verified Day 20 load-test and retrieval-benchmark results.

### Day 19 — Privacy Rights, Retention & Launch Readiness (`50cc2d6`)
- Rebuilt `app/retention.py` for tenant-scoped data export (`FR-12`), user erasure preserving monthly token totals (`FR-13`), and 90-day masked question purging (`NFR-PRV-02`).
- Drafted example privacy notice (`docs/privacy-policy-template.md`) and terms of use (`docs/terms-template.md`).
- Audited all rows in `docs/checklist.md` against live test, evaluation, backup, pricing, and UI checks.

### Day 18 — Enterprise React Frontend (`51369c0`)
- Built accessible, role-aware React 19 + TypeScript portal (`web/src/`) covering Overview, Policy Library, Ask PolicyDesk, Helpdesk, My Data, and Admin Operations/Policies/Audit views.
- Verified contrast (`>= 4.5:1`), labels, keyboard focus, and metadata via `scripts/ui_check.py`.

### Day 17 — Read-Only MCP Server (`7f3554c`)
- Added stdio MCP server (`app/mcp_server.py`) offering strictly read-only `search_documents` and `list_my_tickets` tools bound to `MCP_USER_EMAIL`, plus editor configs in `docs/mcp/`.

### Day 16 — Bounded Helpdesk Agent & Human Approval (`52007ca`)
- Implemented `AgentService` (`app/agent.py`) with 3-tool allowlist, strict Pydantic argument validation, step/token/repeat caps, and atomic single-use 5-minute approval tokens (`pending_actions`).
- Added idempotent ticket creation (`app/tickets.py`) sharing the confirmation write transaction.

### Day 15 — Classic ML Ticket Routing (`18993ac`)
- Built character n-gram TF-IDF + Logistic Regression triage pipeline (`app/ml/triage.py`), leak-checked holdout evaluation (`0.771` macro F1), SHA-256 `model_card.json` verification, and low-confidence `"needs_review"` escalation.

### Day 14 — Secure Web API & Rate Limiting (`52552ca`)
- Implemented `Gateway` middleware and deterministic route discovery (`app/main.py`) with request IDs, size limits, CSRF checks, security headers, and memory-bounded token-bucket rate limiting (`app/ratelimit.py`).

### Day 13 — RAG Pipeline, Caching & Token Budgets (`77ed2c2`)
- Implemented `RagService` (`app/rag.py`), LRU `TTLCache` (`app/cache.py`), and monthly tenant cost/budget accounting (`app/cost.py`) with 7-part access-scoped cache keys and degraded passage fallback.

### Day 12 — AI Safety, PII Masking & Threat Review (`f201c5b`)
- Added input/output guardrails (`app/guardrails.py`), regex PII masking (`app/privacy.py`), attack experiments (`docs/day12-guardrails-and-privacy.md`), and design-review risk updates (`docs/threat-model.md`).

### Day 11 — Model Providers & Resilience (`8ed6cd4`)
- Implemented jittered transient retries and thread-safe 3-state `CircuitBreaker` (`app/resilience.py`) wrapping `GeminiModel`, `OpenAICompatibleModel`, and `OfflineModel` (`app/providers.py`).

### Day 10 — Hybrid Retrieval & Evaluation Metrics (`59eece7`)
- Implemented BM25 + cosine Reciprocal Rank Fusion behind a strict relevance gate (`app/retrieval.py`) and retrieval/evaluation metrics (`app/evaluation.py`).

### Day 9 — Document Chunking & Idempotent Ingestion (`503c2f7`)
- Added heading/window chunking (`app/chunking.py`) and hash-checked, concurrency-safe document ingestion (`app/ingest.py`).

### Day 8 — Identity, Passwords & RBAC (`3e2a9b0`)
- Implemented salted `scrypt` hashing, timing-equalized authentication, 5-attempt account lockouts, 30-minute HS256 JWT sessions, and role enforcement (`app/security.py`).

### Day 7 — Data Model, Tenant Isolation & Audit Chain (`e09bbe6`)
- Implemented SQLite WAL transactions and atomic SQL migrations (`app/db.py`), tenant/department repository access filters and hash-chained audit logging (`app/repo.py`), and PostgreSQL RLS scripts (`db/postgres/`).

### Day 6 — SOLID, Ports & Fail-Fast Config (`6411e21`)
- Defined `ChatModel` and `Embedder` protocols (`app/ports.py`) and immutable, startup-validated `Settings` (`app/config.py`).

### Days 1–5 — Foundation, Requirements, Capacity & Architecture (`da4dff5`–`5c5c3d7`)
- Established initial project scaffolding, MRD (`docs/MRD.md`), Operating Guidelines, PRD (`docs/PRD.md`), capacity/pricing modeling (`app/capacity.py`, `docs/capacity-and-pricing.md`), C4 architecture (`docs/architecture.md`), and ADRs `0001`–`0008`.
