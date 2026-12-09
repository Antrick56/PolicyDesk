# Architecture: PolicyDesk 1.0

Style: modular monolith with ports and adapters, plus one background worker and an optional read-only MCP stdio server.

## Context (C4 level 1)
```mermaid
flowchart LR
  subgraph Users["Organisational Users"]
    E["Employee\n(Asks policy questions, rates answers, raises/views own tickets, exports/erases own data)"]
    S["Support Agent\n(Views & manages organisation tickets)"]
    A["Administrator\n(Manages documents, jobs, ops & audit log)"]
  end

  subgraph PolicyDeskBoundary["PolicyDesk System Boundary"]
    P["PolicyDesk 1.0\n(Cited Policy Q&A, RBAC, Approval Agent,\nTicket Triage, Privacy & Audit)"]
  end

  subgraph ExternalSystems["External Systems & Clients"]
    M["External Model & Embedding Provider\n(Gemini / OpenAI-compatible HTTPS API)"]
    T["AI Assistant Client\n(Calls read-only MCP tools over stdio)"]
    O["Prometheus Monitoring\n(Scrapes protected /metrics endpoint)"]
  end

  E -->|"HTTPS JSON (Cookie + CSRF)"| P
  S -->|"HTTPS JSON (Cookie + CSRF)"| P
  A -->|"HTTPS JSON (Cookie + CSRF)"| P
  P -->|"HTTPS: PII-masked prompts, allowed passages & chunks"| M
  T <-->|"MCP stdio (Read-only, user-scoped)"| P
  O -->|"HTTPS GET /metrics (Bearer token)"| P
```

## Containers (C4 level 2)
```mermaid
flowchart LR
  subgraph UntrustedClient["Client Trust Boundary"]
    B["Browser: React SPA\n(web/dist static bundle)"]
    MCPClient["External AI Assistant\n(MCP Client)"]
  end

  subgraph HostBoundary["Server / Host Trust Boundary"]
    API["Web App: Starlette\n(Gateway Middleware, Auth/JWT, RBAC,\nGuardrails, RAG, Agent, Admin/Privacy APIs)"]
    MemState["In-Process Memory\n(TTLCache & Token-Bucket RateLimiter)"]
    W["Background Worker\n(app.worker: Document Chunking & Ingestion)"]
    MCP["MCP Server\n(app.mcp_server: Read-Only stdio)"]
    DB[("SQLite DB (var/policydesk.db)\ndocuments, chunks+vectors, tickets,\naudit hash chain, jobs, interactions")]
    ML[("Local Triage Model\n(var/model/triage.joblib + SHA-256 card)")]
  end

  subgraph ExternalBoundary["External Trust Boundary (Untrusted Model Output)"]
    LLM["Model API\n(Gemini / OpenAI-style Chat)"]
    EMB["Embedding API\n(Gemini / Offline HashingEmbedder)"]
  end

  subgraph OpsBoundary["Monitoring Boundary"]
    PR["Prometheus"]
  end

  B -->|"HTTPS JSON (HttpOnly Cookie + X-Requested-With)"| API
  MCPClient <-->|"MCP stdio (Bound to MCP_USER_EMAIL)"| MCP
  API <-->|"In-process lookup/limit"| MemState
  API -->|"SQL ? params (tenant_id + department filter)"| DB
  API -->|"In-process classify"| ML
  W -->|"Poll jobs & write chunks"| DB
  MCP -->|"Read-only SQL (user-scoped)"| DB
  API -->|"HTTPS: Masked question + allowed <source> chunks"| LLM
  API -->|"HTTPS: Masked query embedding"| EMB
  W -->|"HTTPS: Document chunk embeddings"| EMB
  PR -->|"GET /metrics (Bearer token)"| API
```

## Diagram Revision Notes (Day 5 Comparison)

Both diagrams above were redrawn from the implemented codebase ([`app/main.py`](../app/main.py), [`app/services.py`](../app/services.py), [`app/worker.py`](../app/worker.py), [`app/mcp_server.py`](../app/mcp_server.py), [`app/providers.py`](../app/providers.py)) and compared against the initial diagrams:

- **What was retained:**
  - All three user roles (`Employee`, `Support agent`, `Administrator`), `PolicyDesk` core boundary, `Model provider`, `AI assistant using MCP`, and `Monitoring` (`Prometheus`) in the Context diagram.
  - The core containers (`Browser: React`, `Web app: Starlette`, `SQLite`, `Worker`, `Model API`, `Ticket model file`, `Prometheus`) and `HTTPS JSON` / `/metrics` relationships in the Container diagram.
- **What was changed:**
  - Added explicit `subgraph` trust boundaries (`Client`, `Server / Host`, `External Model`, `Monitoring`) and labeled authentication/security mechanisms (`HttpOnly` cookie, `X-Requested-With` CSRF header, `Bearer token`, `tenant_id` + department SQL filtering).
  - Separated the `Embedding API` flow from `Model API` and showed both `Web App` (query embedding) and `Worker` (chunk embedding) communicating with it.
  - Added the `MCP Server (app.mcp_server)` container (`stdio`, read-only, reading from SQLite under `MCP_USER_EMAIL`) and `In-Process Memory (TTLCache & RateLimiter)` inside the Starlette process.
- **Why each change was made:**
  - Showing `TTLCache` and `RateLimiter` inside the Starlette process makes clear why running a second Starlette instance requires moving shared state to Redis (step 2 below).
  - Showing `MCP Server` and `Embedding API` accurately reflects existing modules (`app/mcp_server.py`, `app/embeddings.py`, `app/worker.py`) and clarifies all outbound network paths and trust boundaries.

## The answer path
1. Check sign-in, rate limit and input size.
2. Mask personal details. Block known attacks.
3. Load only chunks the user may read. Rank by keywords and vectors.
4. Nothing relevant: say so, with no model call.
5. Cache, then budget, then model (timeout, retry, circuit breaker).
6. Check citations. Record tokens, cost and latency.

## Trust boundaries
Browser to server. Server to model provider. Document text into the prompt (untrusted).

## Ten times the load: change in this order
| Step | Trigger | Change |
| --- | --- | --- |
| 1 | Search above 100 ms or 5,000 chunks | PostgreSQL with pgvector, or Qdrant; index instead of scan |
| 2 | Need a second server | Move data to PostgreSQL; limiter and cache to Redis |
| 3 | Model calls in flight near the thread limit | Async model client, more instances behind a load balancer |
| 4 | Large uploads | Object storage and a managed queue |
| 5 | Many teams changing code | Split a service out only along a clear domain boundary |
