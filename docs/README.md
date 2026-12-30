# PolicyDesk Documentation Hub

Central index of product specifications, architecture decisions, security reviews, operational guides, legal drafts, and engineering notes for **PolicyDesk 1.0**.

---

## 1. Product, Scope & Governance

| Document | Purpose |
| --- | --- |
| [Market Requirements Document (MRD)](MRD.md) | User research summary, business objectives, and initial release boundaries |
| [Product Requirements Document (PRD)](PRD.md) | 57 traceable functional (`FR-01`–`FR-15`) and non-functional (`NFR-*`) requirements + pricing tiers |
| [Corporate Operating Guidelines](POLICYDESK_OPERATING_GUIDELINES.md) | Role responsibilities (Employees, HR, Support, Admins, PolicyDesk Team) and governance controls |
| [AI Assistant & Engineering Rules](../AGENTS.md) | Architectural boundaries, SQL safety, security invariants, and required quality checks |

---

## 2. System Architecture & ADRs

| Document | Purpose |
| --- | --- |
| [Architecture Overview](architecture.md) | C4 Context & Container diagrams, answer pipeline, trust boundaries, and 5-stage scaling order |
| [ADR 0001 — Modular Monolith](adr/0001-modular-monolith.md) | Single deployable monolith + worker over microservices/serverless for v1 |
| [ADR 0002 — SQLite First, PostgreSQL Next](adr/0002-sqlite-first.md) | Zero-setup SQLite start with tested PostgreSQL RLS upgrade path |
| [ADR 0003 — RAG over Fine-Tuning](adr/0003-rag-not-fine-tuning.md) | Live, citable, access-filtered retrieval instead of fine-tuning policy text into weights |
| [ADR 0004 — Hybrid Search & Relevance Gate](adr/0004-hybrid-search.md) | BM25 + cosine vectors joined by Reciprocal Rank Fusion behind a strict threshold |
| [ADR 0005 — No Streaming in v1](adr/0005-no-streaming.md) | Validate citations, links, HTML, and canary markers before showing any reply |
| [ADR 0006 — Bounded Own Agent Loop](adr/0006-own-agent-loop.md) | Explicit tool allowlist, Pydantic validation, step/token caps, and human write approval |
| [ADR 0007 — Classic ML Ticket Triage](adr/0007-classic-ml-triage.md) | Character n-gram TF-IDF + Logistic Regression with low-confidence human escalation |
| [ADR 0008 — Shared Multi-Tenant Database](adr/0008-shared-multi-tenant-database.md) | Shared tenant-scoped schema + PostgreSQL Row Level Security (`db/postgres/schema_rls.sql`) |

### Day 5 Architecture Drills & Evaluations

- [ADR 8 Presentation & Counterargument Defence](day5-adr-defence.md)
- [Three-Architecture Option Comparison (Simplest vs. Balanced vs. Scalable)](day5-architecture-comparison.md)
- [Break-It Drill: Company-Network-Only Deployment Constraint](day5-company-network-constraint.md)
- [Standalone Architecture Drill: Exam Results Portal](day5-exam-results-portal.md)

---

## 3. Security, Operations & Capacity

| Document | Purpose |
| --- | --- |
| [Threat Model](threat-model.md) | STRIDE analysis, OWASP Top 10 for LLM Applications (2026), Agentic risks, and residual risks |
| [Incident Runbook](runbook.md) | Incident roles, response playbooks (`R1`–`R7`), rollback table, and backup/restore procedure |
| [Capacity, Cost, Pricing & Availability](capacity-and-pricing.md) | Little's Law concurrency derivations, 10k vs. 100k scaling, unit economics, 99.5% availability, RPO/RTO |
| [Production Readiness & Launch Checklist](checklist.md) | Audited status (`pass` / `gap` / `not verified`) across security, scale, recovery, legal, and UI hygiene |
| [MCP Client Configs](mcp/) | Sample `stdio` configs for Antigravity ([`antigravity-mcp_config.json`](mcp/antigravity-mcp_config.json)) and VS Code ([`vscode-mcp.json`](mcp/vscode-mcp.json)) |

---

## 4. Legal & Launch Hygiene Drafts

> **Notice:** Marked as demonstration drafts; qualified legal counsel must review prior to external or production launch.

- [Privacy Notice (Draft)](privacy-policy-template.md)
- [Terms of Use (Draft)](terms-template.md)

---

## 5. Deep-Dive Engineering Notes

- [Day 6 — SOLID, Ports & Adapters, and Fail-Fast Configuration](day6-solid-and-configuration.md)
- [Day 12 — Guardrails, PII Masking Limitations & Attack Experiments](day12-guardrails-and-privacy.md)
- [Day 13 — RAG Pipeline, 7-Part Cache Key & Token Budgets](day13-rag-cache-and-budget.md)
- [Day 14 — Secure Web API, Gateway Middleware & Token-Bucket Rate Limiting](day14-secure-web-api.md)
- [Day 20 — Scalability, Background Jobs & Load Testing](day20-scalability-and-performance.md)
- [Day 21 — Monitoring, Observability & AI Quality Gate](day21-monitoring-and-ai-quality.md)
