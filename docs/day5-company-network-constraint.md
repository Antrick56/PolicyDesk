# Day 5 — Break-It Exercise: Company-Network-Only Constraint

> **New Constraint:** *All company data must remain inside the company's network.*  
> **Note:** This analysis evaluates how this constraint affects the recommended Balanced Architecture ([docs/day5-architecture-comparison.md](day5-architecture-comparison.md)) and current PolicyDesk design ([docs/architecture.md](architecture.md)). No architectural change is claimed compliant without formal security, legal, and penetration-test validation.

---

## 1. Why Moving the Database On-Premises Is Not Enough

A common mistake is assuming that hosting PostgreSQL or SQLite inside the corporate LAN satisfies "data stays inside the company network." In PolicyDesk, **five other flows** can carry company data outside the network unless redesigned:

1. **External LLM API calls** transmit retrieved policy `<source>` passages and employee questions (even after PII masking) to third-party public cloud endpoints (`generativelanguage.googleapis.com` or OpenAI-compatible URLs).
2. **External Embedding API calls** transmit every policy document chunk during ingestion (`app.worker`) and every user query (`RagService`) over the internet.
3. **Cloud-hosted SaaS logging, metrics, or error trackers** could receive request metadata or operational summaries if shipped off-network.
4. **Off-site cloud backups** copy the entire database—including documents, tickets, and masked questions—outside the corporate perimeter unless encrypted with customer-managed keys inside company-controlled infrastructure.
5. **Browser & MCP access** outside the corporate VPN/LAN exposes policy answers over external networks unless restricted to internal ingress or VPN.

---

## 2. Impact Analysis Across All Ten Areas

### 1. External Language Model API Usage (MUST CHANGE)
- **Impact:** Public SaaS LLM endpoints (`GeminiModel`, public `OpenAIModel`) violate the constraint because company policy text leaves the corporate network on every non-cached Q&A call.
- **Self-hosted vs. Approved Private Deployment:**
  - **Strict physical interpretation:** Run an open-weights model on internal GPU servers (e.g., via vLLM/Ollama behind an OpenAI-compatible internal URL `LLM_API_URL`) so packets never leave the LAN/corporate WAN.
  - **Approved private cloud deployment (conditional):** If the company's security/legal policy treats an isolated private VPC (e.g., private-link/VPC-peered Vertex AI or Azure OpenAI endpoint with zero internet egress, zero prompt/output retention, and customer-managed keys) as an extension of the company network, that can satisfy the constraint *only if formally approved* by InfoSec. Otherwise, self-hosted internal inference is mandatory.

### 2. Document Storage (MUST CHANGE if Cloud Object Store Was Planned; UNCHANGED if Internal)
- **Impact:** Any uploaded policy markdown/text or future object storage cannot live in multi-tenant public cloud buckets outside the company network.
- **Required Change:** Store policy documents and raw source files exclusively on internal servers, company-controlled NAS/SAN, or an on-premises/VPC-isolated database/S3-compatible store.

### 3. Database Hosting (MUST CHANGE for Public Cloud Managed DB)
- **Impact:** External SaaS/public-cloud database hosting places documents, embeddings, tickets, and audit logs outside the network.
- **Required Change:** Host PostgreSQL (`pgvector` + RLS) or SQLite on company-owned servers or inside a private corporate VPC with no public endpoint.

### 4. Embeddings and Vector Search (MUST CHANGE if Using External `GeminiEmbedder`)
- **Impact:** `EMBEDDING_PROVIDER=gemini` sends every document chunk and search query externally.
- **Required Change:** Replace external embedding API calls with an internal embedding model running inside the company network (e.g., local sentence-transformer service on internal compute, or `HashingEmbedder` if semantic quality meets `NFR-AI-01` golden-set thresholds—note that `HashingEmbedder` has lower semantic recall than dense neural embeddings and must be evaluated against the golden set).

### 5. Background Workers (HOSTING CHANGES; ARCHITECTURE UNCHANGED)
- **Impact:** `app.worker` itself uses the same polling architecture, but it calls `services.embedder` during ingestion.
- **Required Change:** Deploy worker processes strictly inside the internal network and point `EMBEDDING_PROVIDER` / `LLM_API_URL` exclusively at internal endpoints.

### 6. Authentication and Identity Integration (UNCHANGED FOR V1, OPTIONAL INTERNAL SSO)
- **Impact:** PolicyDesk's built-in `scrypt` + local HS256 JWT cookie (`FR-01`) keeps all credentials inside the database on the company network.
- **Required Change:** No change strictly required for v1; optionally integrate with an internal corporate IdP (internal LDAP/OIDC) over the LAN/VPN, keeping `SECRET_KEY` in an internal vault.

### 7. Logging and Monitoring (MUST CHANGE IF USING EXTERNAL SaaS; INTERNAL PROMETHEUS REMAINS)
- **Impact:** Sending logs, traces, or `/metrics` to an external third-party APM/SaaS exposes metadata outside the network.
- **Required Change:** Run Prometheus, log aggregation, and dashboards entirely inside the corporate network; retain `NFR-OBS-03` (never log questions or passwords).

### 8. Backups and Disaster Recovery (MUST CHANGE DESTINATION)
- **Impact:** Off-site public-cloud backup buckets violate the boundary unless company-controlled.
- **Required Change:** Replicate encrypted backups (`scripts/backup.py` or `pg_dump`/WAL archiving) to a secondary internal site or air-gapped/company-owned vault within the corporate network, still verifying `RPO <= 1h` and `RTO <= 4h` (`NFR-REL-06`).

### 9. Network Boundaries and Outbound Connections (MUST CHANGE)
- **Impact:** Currently the server requires outbound HTTPS to external LLM/embedding APIs.
- **Required Change:** Enforce firewall/egress-deny policies blocking all internet-bound traffic from the app, worker, and DB subnets; expose the web UI only over corporate LAN/VPN/internal reverse proxy with internal TLS certificates.

### 10. Security and Compliance Implications
- **Positive:** Eliminates third-party AI data-transit exposure and reduces external attack surface.
- **New Risks / Trade-offs:** Internal model hosting adds GPU hardware cost, model-patching burden, and capacity limits (local model latency `model_seconds` may rise under concurrency, increasing `model_calls_in_flight` per Little's Law). Classic ML triage (`triage.joblib` with SHA-256 verification per `NFR-SEC-09`) already runs 100% locally and remains unaffected.
- **Validation Required:** Compliance **cannot be assumed** from architectural diagrams alone; it requires firewall egress audits, DNS/packet verification, internal penetration testing, and formal InfoSec/legal sign-off.

---

## 3. Decision Impact Summary Table

| Existing decision | Impact of new constraint | Required change | Reason |
| --- | --- | --- | --- |
| External LLM provider (`GeminiModel` / public `OpenAIModel`) | **Must change** | Switch `LLM_API_URL` to an on-network self-hosted model server (or formally approved private-link VPC endpoint with zero egress/retention). | Policy `<source>` chunks and user questions leave the company network on every cache miss. |
| External embeddings (`GeminiEmbedder`) | **Must change** | Run a self-hosted embedding service inside the company network (or validated local embedder meeting `NFR-AI-01`). | Document ingestion and search queries send company text to external APIs. |
| Managed database hosting (public cloud Option B) | **Must change** | Host PostgreSQL (`pgvector` + RLS) or SQLite strictly on internal/corporate-VPC servers with no public IP. | All documents, tickets, users, and audit logs live in the database. |
| Off-site backup storage | **Must change** | Store encrypted backups on secondary internal company infrastructure / corporate DR site. | Uncontrolled off-site backups move all company data outside the network. |
| Outbound firewall / ingress exposure | **Must change** | Block internet egress from app/worker/DB tiers; restrict UI/API ingress to LAN/VPN. | Prevents accidental exfiltration and unauthorised external access. |
| External SaaS monitoring (if used) | **Must change** | Run Prometheus and log storage strictly inside the company network. | Operational logs/metrics must stay within the network boundary. |
| Modular monolith + worker ([ADR 1](adr/0001-modular-monolith.md)) | **Unchanged** | Keep Starlette app + background worker; only change deployment location and internal endpoint URLs. | Port/adapter separation (`app/ports.py`, `app/providers.py`) isolates provider swaps to config/adapters (`NFR-MNT-01`). |
| RAG over fine-tuning ([ADR 3](adr/0003-rag-not-fine-tuning.md)) & Hybrid search ([ADR 4](adr/0004-hybrid-search.md)) | **Unchanged** | Keep RAG + BM25/vector hybrid search + relevance gate inside internal network. | Access filtering before retrieval (`FR-02`) remains essential even internally. |
| No streaming ([ADR 5](adr/0005-no-streaming.md)) & Own agent loop ([ADR 6](adr/0006-own-agent-loop.md)) | **Unchanged** | Retain post-generation citation/safety checks and human approval for ticket writes. | Untrusted internal documents and model output still require guardrails. |
| Classic ML ticket triage ([ADR 7](adr/0007-classic-ml-triage.md)) | **Unchanged** | Keep local `triage.joblib` + SHA-256 verification. | Runs entirely in-process with zero external network calls. |
| Shared multi-tenant DB ([ADR 8](adr/0008-shared-multi-tenant-database.md)) & Built-in auth (`FR-01`) | **Unchanged** (if single corporate deployment or multi-dept) | Keep `tenant_id` + department isolation and `scrypt` + 30-min JWT sessions (optionally bind to internal IdP later). | Internal departments/subsidiaries still require strict access boundaries (`FR-02`). |
