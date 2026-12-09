# Day 5 — PolicyDesk Architecture Comparison & Recommendation

> **Important Distinction:** This document compares **three proposed architectural options** against [docs/PRD.md](PRD.md). It does **not** describe all three options as implemented or load-tested. Currently, PolicyDesk implements a single-host Starlette modular monolith with SQLite and a separate background worker ([docs/architecture.md](architecture.md)).

---

## 1. Option A — Simplest Architecture (Single-Host Modular Monolith with SQLite)

The simplest reasonable architecture that satisfies the functional scope of [docs/PRD.md](PRD.md) on a single host with minimal infrastructure.

### Mermaid Architecture Diagram

```mermaid
flowchart LR
  subgraph TrustBoundaryBrowser["Untrusted Client Boundary"]
    U["Employee / Support / Admin\n(React SPA in Browser)"]
    MCPClient["Local AI Assistant\n(MCP Host)"]
  end

  subgraph TrustBoundaryHost["Single-Host Application Boundary (Company / VM)"]
    Web["Starlette Web App\n(Auth, RBAC, Guardrails, RAG, Triage, Agent)\n+ In-Memory TTL Cache & Rate Limiter"]
    MCP["MCP Server\n(stdio, read-only)"]
    Worker["Background Worker\n(Polling Job Queue)"]
    ML["Local Triage Model\n(triage.joblib + SHA-256 check)"]
    DB[("SQLite DB\n(WAL mode, tenant_id scoped)")]
  end

  subgraph TrustBoundaryExternal["External Trust Boundary (Untrusted / Third-Party)"]
    LLM["External Model API\n(Gemini / OpenAI-compatible)"]
    Embed["External Embedding API\n(or local HashingEmbedder)"]
  end

  U -->|"HTTPS JSON\n(HttpOnly Cookie + CSRF Header)"| Web
  MCPClient -->|"stdio\n(Bound to signed-in user)"| MCP
  Web -->|"SQL ? params + tenant_id"| DB
  Web -->|"In-process"| ML
  MCP -->|"Read-only SQL via RagService/TicketService"| DB
  Worker -->|"Poll & write chunks/jobs"| DB
  Web -->|"HTTPS: Masked question + allowed chunks"| LLM
  Web -->|"HTTPS: Masked query embedding"| Embed
  Worker -->|"HTTPS: Document chunk embeddings"| Embed
```

### Main Components
- **Browser Frontend:** React SPA served as static assets by the backend (`web/dist`), communicating over HTTPS JSON.
- **Starlette Modular Monolith:** Single Python web process hosting authentication (`scrypt`, HS256 JWT cookies), CSRF/rate-limit middleware, PII masking, prompt-injection guardrails, hybrid BM25 + vector retrieval, in-memory TTL cache (`TTLCache`), citation verification, approval-gated agent loop, and classic ML ticket triage (`triage.joblib`).
- **Background Worker:** Separate Python process (`app.worker`) polling the SQLite `jobs` table for asynchronous document ingestion (`FR-14`).
- **MCP Server:** Local `stdio` read-only server (`app.mcp_server`) scoped to a single configured user (`FR-11`).
- **SQLite Database:** Single-file relational store (users, documents, chunks + vectors, interactions, tickets, audit hash chain, jobs).

### Data Flow
1. Browser sends `POST /api/login`; Starlette verifies `scrypt` password hash, enforces lockout (`NFR-SEC-04`), issues a 30-minute HS256 JWT in an `HttpOnly`, `SameSite=Strict` cookie (`FR-01`).
2. Browser sends `POST /api/ask`; middleware validates CSRF header (`X-Requested-With`), body size (`NFR-SEC-06`), rate limit, and JWT (`NFR-SEC-05`).
3. Question is PII-masked (`NFR-PRV-01`) and checked for injection (`NFR-AI-03`); `repo.readable_chunks` filters SQLite rows strictly by `tenant_id` and `user.readable_departments()` (`FR-02`, `NFR-SEC-02`) before hybrid BM25 + cosine ranking.
4. If no chunk passes the relevance gate, `NOT_FOUND` is returned with zero LLM calls (`FR-04`).
5. Cache lookup keys on `(tenant_id, sorted(readable_departments), question, ...)` so cached replies never cross access groups. On cache miss and within monthly org token budget (`NFR-COST-01`), Starlette calls the external LLM with timeout/retry/circuit breaker (`NFR-REL-02`, `NFR-REL-03`), verifies citations and strips HTML/links (`NFR-AI-02`), logs cost/latency (`NFR-OBS-01`), and returns JSON.

### Security Boundary & Isolation
- **Boundaries:** Browser <-> Starlette (cookie/CSRF), Starlette/Worker <-> External LLM/Embedding APIs (only PII-masked text and user-permitted chunks cross outward; LLM output and document text are treated as untrusted), and Starlette <-> SQLite.
- **Auth/Authz & Isolation:** Server-side JWT verification and role checks (`employee`, `support`, `admin`) on every private route. Organisation and department isolation are enforced in application SQL `WHERE` clauses and cache keys.

### Cost Drivers
- External LLM input/output tokens and embedding API calls (variable; ~\$135–\$645/month at 10,000 users depending on context length and cache hit rate per [docs/capacity-and-pricing.md](capacity-and-pricing.md)).
- One small application VM/container with persistent block storage (~1–2 vCPU, 1–2 GB RAM).

### Main Failure Scenario
- **Single-host or disk failure / SQLite write contention:** Because all HTTP traffic, the worker, and the single SQLite file reside on one host, a host crash, container restart on ephemeral storage, or heavy concurrent document ingestion/writes causes downtime or `SQLITE_BUSY` write stalls (`NFR-AVL-01` 99.5% target has zero redundancy).

### Required Team Skills
- Python (Starlette, SQLite, scikit-learn), React/TypeScript, basic Linux/container deployment, and SQLite backup/restore operations.

### Advantages and Disadvantages
- **Advantages:** Minimal operational footprint; zero database server cost; easy local laptop setup; fast iteration for a small team.
- **Disadvantages:** Single point of failure (cannot run two active web servers safely against local SQLite); in-memory cache and rate limits reset on restart; full-scan vector search hits latency limits around 5,000 chunks (`NFR-PERF-04`).

---

## 2. Option B — Balanced Architecture (Modular Monolith + Worker + PostgreSQL/pgvector + Redis)

A balanced production architecture preserving the modular monolith codebase ([ADR 1](adr/0001-modular-monolith.md)) while moving stateful dependencies out of process to meet availability (`NFR-AVL-01`), database-enforced isolation (`NFR-SEC-02`), and scaling targets (`NFR-PERF-04`, `NFR-SCAL-01`).

### Mermaid Architecture Diagram

```mermaid
flowchart LR
  subgraph UntrustedClients["Untrusted Client Boundary"]
    U["Employee / Support / Admin\n(React SPA)"]
    MCPClient["AI Assistant\n(MCP Client)"]
  end

  subgraph EdgeBoundary["Edge / Ingress Boundary"]
    LB["HTTPS Load Balancer / Reverse Proxy\n(TLS Termination, Edge Rate Limit)"]
  end

  subgraph AppCluster["Private Application Tier (2+ Stateless Instances)"]
    App1["Starlette App Instance 1\n(Auth, RBAC, Guardrails, RAG, Agent, Triage)"]
    App2["Starlette App Instance 2\n(Auth, RBAC, Guardrails, RAG, Agent, Triage)"]
    Worker["Background Worker(s)\n(Async Document Ingestion & Retention Purge)"]
    MCP["MCP Server Process\n(Read-only, User-scoped)"]
  end

  subgraph DataTier["Private Data Tier"]
    Redis[("Redis\n(Shared Answer Cache & Rate Limits)")]
    PG[("Managed PostgreSQL + pgvector\n(Row Level Security + Audit Chain + Jobs)")]
    Prom["Prometheus & Log Collector"]
  end

  subgraph ExternalAI["External AI Providers (Untrusted Output)"]
    LLM["External Model API\n(Gemini / OpenAI-compatible)"]
    Embed["External Embedding API"]
  end

  U -->|"HTTPS JSON"| LB
  MCPClient -->|"stdio / Authenticated RPC"| MCP
  LB --> App1
  LB --> App2
  App1 -->|"TLS + tenant_id session var"| PG
  App2 -->|"TLS + tenant_id session var"| PG
  App1 -->|"Cache & Rate Limits"| Redis
  App2 -->|"Cache & Rate Limits"| Redis
  Worker -->|"Claim jobs & write indexed chunks"| PG
  Worker -->|"Invalidate cache on doc change"| Redis
  MCP -->|"Read-only queries (scoped to user)"| PG
  App1 -->|"Masked prompts + allowed chunks"| LLM
  App2 -->|"Masked prompts + allowed chunks"| LLM
  App1 -->|"Query embeddings"| Embed
  Worker -->|"Chunk embeddings"| Embed
  Prom -->|"Scrape /metrics (Bearer token)"| App1
  Prom -->|"Scrape /metrics (Bearer token)"| App2
```

### Main Components
- **HTTPS Load Balancer:** Terminates TLS, distributes traffic across 2 stateless Starlette instances, and shields the app tier from malformed edge floods.
- **2+ Stateless Starlette App Instances:** Identical modular monolith containers running all domain logic, guardrails, RAG orchestration, approval-gated agent, and local `triage.joblib` inference.
- **Separate Worker Process(es):** Runs ingestion (`FR-14`) and retention purge (`NFR-PRV-02`) reliably without blocking web request threads.
- **Managed PostgreSQL + `pgvector`:** Stores tenants, users, documents, HNSW/IVFFlat-indexed chunk embeddings, tickets, jobs, and hash-chained audit logs, enforcing tenant isolation via **Row Level Security (RLS)** (`db/postgres/schema_rls.sql`).
- **Redis:** Shared TTL cache (`NFR-PERF-02`) and distributed token-bucket rate limiter (`NFR-SEC-04`) across app instances, with immediate cache invalidation when documents update.
- **Prometheus & Structured Logging:** Scrapes protected `/metrics` (`NFR-OBS-02`) and collects request-ID logs free of PII/questions (`NFR-OBS-03`).

### Data Flow
1. Client connects over HTTPS to the Load Balancer, which forwards to App Instance 1 or 2.
2. App validates the 30-minute JWT cookie (`FR-01`), CSRF header, and Redis-backed rate limit.
3. App opens a PostgreSQL transaction setting `app.tenant_id` for RLS, then filters chunks by `user.readable_departments()` (`FR-02`) and queries `pgvector` + PostgreSQL full-text/BM25 ranking (`NFR-PERF-04`).
4. Cache keys in Redis include `(tenant_id, readable_departments, prompt_version, model, question)` and a document-version epoch so updates invalidate stale answers across all instances.
5. On cache miss and budget approval, the app calls the external LLM with PII-masked text and allowed `<source>` chunks, validates citations/HTML (`NFR-AI-02`), stores masked interaction metadata and cost (`NFR-OBS-01`), and returns the checked reply.

### Security Boundary & Isolation
- **Defense in depth:** Application `WHERE` clauses + PostgreSQL `FORCE ROW LEVEL SECURITY` (`db/postgres/schema_rls.sql`) ensure a missed SQL filter cannot leak cross-organisation data. Department boundaries are enforced in repository queries before ranking and mirrored in Redis cache keys.
- **Network segmentation:** PostgreSQL and Redis sit in private subnets inaccessible from the public internet; only the app/worker tier initiates outbound HTTPS calls to the external LLM/embedding endpoints.

### Cost Drivers
- External LLM & embedding token usage (variable, dominant at higher user counts).
- Managed PostgreSQL (`pgvector`) + small Redis instance + 2 small app containers + 1 worker container (roughly aligns with or slightly above the `\$600/month` reference fixed-cost assumption in [docs/capacity-and-pricing.md](capacity-and-pricing.md), though actual vendor pricing must be quoted).

### Main Failure Scenario
- **Managed database or external LLM provider outage:** If PostgreSQL becomes unavailable, all authenticated requests and ticket/audit writes fail until failover completes; if the external LLM fails or times out, the circuit breaker trips (`NFR-REL-03`) and PolicyDesk degrades to returning ranked policy passages (`NFR-REL-04`).

### Required Team Skills
- Python backend engineering (Starlette, SQL/PostgreSQL, `pgvector`, RLS), React/TypeScript, Redis operations, container orchestration (Docker Compose / managed PaaS / Kubernetes), and Prometheus monitoring.

### Advantages and Disadvantages
- **Advantages:** High availability across 2 app instances (`NFR-AVL-01`); database-enforced tenant isolation (`NFR-SEC-02`, OWASP LLM09); sub-100ms indexed vector search beyond 5,000 chunks (`NFR-PERF-04`); preserves simple modular monolith codebase.
- **Disadvantages:** Higher fixed infrastructure cost and ops complexity than SQLite; requires managing PostgreSQL migrations, RLS session context, and Redis cache invalidation.

---

## 3. Option C — Most Scalable Architecture (Distributed Microservices & Dedicated Search/Queue Tiers)

A distributed, service-oriented architecture designed for substantially higher workload (e.g., 100,000+ users, 20+ burst req/s, tens of millions of document chunks, multi-region tenants) where components scale and deploy independently.

### Mermaid Architecture Diagram

```mermaid
flowchart LR
  subgraph ClientEdge["Untrusted Client & Edge Boundary"]
    U["Users (React SPA on CDN)"]
    MCPClient["External AI Assistants"]
    WAF["CDN / WAF / API Gateway\n(JWT Auth, Rate Limit, Tenant Context)"]
  end

  subgraph Microservices["Private Kubernetes / Service Mesh Tier"]
    AuthSvc["Identity & Session Service"]
    QuerySvc["RAG Query & Guardrails Service\n(Auto-scaled Pods)"]
    AgentSvc["Agent & Ticket Service\n(ML Triage Sidecar/Service)"]
    IngestSvc["Document Ingestion & Chunking Workers\n(Auto-scaled Consumers)"]
    AdminSvc["Admin, Privacy & Audit Service"]
    MCPSvc["Remote MCP Gateway\n(OAuth/Token-Scoped, Read-only)"]
  end

  subgraph DataAndMessaging["Private Distributed Data & Messaging Tier"]
    Cache[("Redis Cluster\n(Tenant-partitioned Cache)")]
    ObjStore[("Object Storage (S3/GCS)\n(Raw Policy Documents)")]
    Queue[("Managed Message Queue\n(SQS / PubSub / Kafka)")]
    VDB[("Dedicated Vector DB Cluster\n(Qdrant / Milvus, Tenant Namespaces)")]
    PGCluster[("PostgreSQL Primary + Read Replicas\n(RLS, Tickets, Interactions)")]
    AuditLog[("Append-Only WORM Audit Store")]
  end

  subgraph ExternalOrHostedAI["External / Managed AI Tier"]
    LLMGW["LLM Router / Gateway\n(Multi-provider Failover)"]
    EmbedSvc["Dedicated Embedding Service"]
  end

  U -->|"HTTPS"| WAF
  MCPClient -->|"Authenticated MCP"| MCPSvc
  WAF --> AuthSvc
  WAF --> QuerySvc
  WAF --> AgentSvc
  WAF --> AdminSvc
  QuerySvc --> Cache
  QuerySvc --> VDB
  QuerySvc --> PGCluster
  QuerySvc --> LLMGW
  QuerySvc --> EmbedSvc
  AgentSvc --> PGCluster
  AgentSvc --> VDB
  AdminSvc --> ObjStore
  AdminSvc --> Queue
  AdminSvc --> PGCluster
  AdminSvc --> AuditLog
  Queue --> IngestSvc
  IngestSvc --> ObjStore
  IngestSvc --> EmbedSvc
  IngestSvc --> VDB
  IngestSvc --> PGCluster
  MCPSvc --> QuerySvc
  MCPSvc --> AgentSvc
```

### Main Components
- **CDN + WAF + API Gateway:** Serves static React assets globally, terminates TLS, enforces edge WAF/rate limits, validates JWTs, and forwards verified user/tenant identity headers over mTLS inside the service mesh.
- **Decomposed Domain Services:** Separate deployable services for Auth/Sessions, RAG Query & Guardrails, Agent & Ticket Triage, Admin/Privacy/Audit, Ingestion Workers, and a remote MCP Gateway.
- **Distributed Data & Messaging:** Object storage for raw documents, managed message queue for ingestion jobs, dedicated distributed Vector DB (e.g., Qdrant) partitioned by tenant, PostgreSQL primary + read replicas with RLS, WORM-backed audit store, and Redis cluster.
- **Multi-Provider LLM Gateway:** Routes across multiple model endpoints with regional affinity and automatic failover.

### Data Flow
1. Browser authenticates via Identity Service and submits questions through CDN/WAF/API Gateway, which validates the 30-minute token and injects signed internal identity/department claims.
2. RAG Query Service checks tenant-prefixed Redis Cluster; on miss, masks PII, verifies injection rules, queries the Vector DB filtered by `tenant_id` and `readable_departments`, and enforces the relevance gate.
3. LLM Gateway selects an approved provider within the org's monthly token budget, verifies citations/HTML, emits async telemetry/audit events to the WORM audit store, and returns the response.
4. Document uploads write to Object Storage and publish to the managed queue; auto-scaled Ingestion Workers chunk, embed, and upsert into both PostgreSQL and the Vector DB, then broadcast cache-invalidation keys.

### Security Boundary & Isolation
- **Boundaries:** Public Edge <-> API Gateway (WAF/TLS), Gateway <-> Internal Service Mesh (mTLS + signed internal user context), Services <-> Data Tiers (tenant-scoped namespaces in Vector DB + PostgreSQL RLS + tenant-prefixed Redis keys), and Services <-> External LLM Gateway.
- **Access Preservation:** Every service-to-service call carries the verified `User` principal (never trusting raw client tenant/department params); retrieval, caching, and MCP tools enforce identical tenant + department filters.

### Cost Drivers
- Multi-service Kubernetes cluster, managed PostgreSQL primary + replicas, dedicated Vector DB cluster, Redis Cluster, managed queue, object storage, WORM log storage, and multi-provider LLM token volume (high fixed baseline + significant engineering/SRE staffing cost).

### Main Failure Scenario
- **Distributed state inconsistency & partial outage:** Network partitions or message-queue lag between PostgreSQL, the Vector DB, and Redis Cluster can cause stale search results or split-brain cache/document versions, while misconfigured service-mesh IAM or JWT propagation can cause cascading `401`/`503` failures across services.

### Required Team Skills
- Distributed systems architecture, Kubernetes/service-mesh operations, Terraform/IaC, dedicated Vector DB tuning, event-driven messaging, database replication, SRE/observability, and multi-service CI/CD.

### Advantages and Disadvantages
- **Advantages:** Independent horizontal scaling of query, ingestion, and ML triage tiers; handles 100k+ users, large corpora, and strict regional residency isolation (`docs/PRD.md` open questions).
- **Disadvantages:** Severe over-engineering for 2 req/s burst traffic; slows down a 4-person team; high fixed cloud and maintenance costs; complex end-to-end testing and debugging.

---

## 4. Decision Matrix & Recommendation

Scale: **1 = Poor / Highest Cost or Complexity** to **5 = Best / Lowest Cost or Complexity** (higher score is better on every criterion).

| Criterion | Weight | Option A (Simplest: SQLite Monolith) | Option B (Balanced: Monolith + PG/pgvector + Redis) | Option C (Most Scalable: Microservices + Vector DB) |
| --- | --- | --- | --- | --- |
| Initial implementation cost | High | 5 (already built) | 4 (repo swap + RLS/Redis wiring) | 1 (full service split & infra) |
| Operational cost | High | 5 (single small VM) | 4 (modest managed DB + Redis + 2 nodes) | 1 (multi-cluster + SRE overhead) |
| Scalability | Medium | 2 (1 writer, <5k chunks scan) | 4 (2+ app nodes, pgvector index, Redis) | 5 (independent tier auto-scaling) |
| Reliability | High | 2 (single host, no failover) | 4 (2 app nodes, managed DB backups/HA) | 4 (redundant, but complex failure modes) |
| Security | High | 3 (app-level SQL filters only) | 5 (app filters + DB-enforced RLS) | 5 (RLS + namespaces + mTLS, larger surface) |
| Maintainability | High | 5 (one repo, simple tests) | 4 (one codebase, clear ports/adapters) | 2 (distributed repos/contracts/debugging) |
| Development complexity | High | 5 (minimal moving parts) | 4 (standard web + DB patterns) | 1 (async sagas, mesh, distributed tracing) |
| Suitability for PolicyDesk PRD | High | 3 (misses 99.5% HA & >5k scale) | **5 (matches 10k users, 99.5% HA, 4-person team)** | 2 (grossly disproportionate to 2 req/s) |

### Recommended Architecture: **Option B — Balanced Architecture (Modular Monolith + Worker + PostgreSQL/`pgvector` + Redis)**

1. **Why Option B is the best current choice for the full PolicyDesk 1.0 PRD:**
   - The PRD specifies **10,000 target users**, **99.5% monthly availability** (`NFR-AVL-01`), **RPO 1h / RTO 4h** (`NFR-REL-06`), **zero cross-tenant leaks** (`NFR-SEC-02`), and **search <100 ms past 5,000 chunks** (`NFR-PERF-04`), built by a small team ([ADR 1](adr/0001-modular-monolith.md)).
   - Option B preserves the clean modular monolith codebase and port/adapter boundaries already in `app/` while eliminating SQLite's single-node bottleneck, enforcing tenant isolation inside PostgreSQL via RLS ([`db/postgres/schema_rls.sql`](../db/postgres/schema_rls.sql)), enabling two app instances behind a load balancer for 99.5% availability, and scaling vector search via `pgvector`.
2. **Why Options A and C were rejected as the target 1.0 production architecture:**
   - **Option A** is ideal for local development, student labs, and low-cost single-customer pilots (and is what runs today), but it cannot run two active app servers for zero-downtime deploys/failover, keeps cache and rate limits in single-process memory, and relies purely on application `WHERE` clauses without database-level RLS.
   - **Option C** solves problems PolicyDesk does not have at ~2.08 burst req/s (`docs/capacity-and-pricing.md`) and would bury a small engineering team in distributed-systems complexity, network hops, and high fixed cloud spend.
3. **Trade-offs accepted with Option B:**
   - Higher monthly infrastructure cost and operational setup than SQLite (managing PostgreSQL, Redis, and two app containers).
   - App modules (`rag`, `agent`, `tickets`, `triage`) still scale together inside one image rather than independently.
4. **Evidence that would make us reconsider this recommendation:**
   - **Move down to Option A:** Pilot deployment has <500 users, zero budget, accepts occasional single-node maintenance downtime, and stays under 5,000 chunks.
   - **Move up to Option C:** Sustained burst load exceeds ~20 req/s (e.g., 100,000+ users), chunk volume outgrows `pgvector` latency targets (<100 ms), multiple independent teams block each other on monolith deploys ([ADR 1](adr/0001-modular-monolith.md)), or strict multi-region data residency requires isolated regional data/compute planes.
