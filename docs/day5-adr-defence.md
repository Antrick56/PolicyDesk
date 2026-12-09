# Day 5 — ADR 8 Defence: Two-Minute Presentation & Counterargument

**Subject:** [ADR 8: Shared multi-tenant database with tenant isolation](adr/0008-shared-multi-tenant-database.md)

---

## 1. Two-Minute Spoken Presentation Script

> **Estimated speaking time:** ~2 minutes (~280 words at a natural 140 wpm engineering pace).

"Hello—today I want to walk through **ADR 8: choosing a shared multi-tenant database with strict tenant isolation** for PolicyDesk, rather than spinning up a separate database per customer organisation.

First, **the problem**. PolicyDesk serves multiple organisations and enforces strict isolation across organisations and departments—zero cross-tenant leaks is a hard security and release-gate requirement. At the same time, we are a four-person team targeting affordable per-user pricing, repeatable migrations, and one-hour RPO / four-hour RTO backups.

We evaluated **two realistic alternatives**: first, one database per organisation—separate SQLite files or PostgreSQL instances per customer; and second, a **shared multi-tenant database** where every table carries `tenant_id`, every repository query and cache key filters by tenant and readable departments, and moving to PostgreSQL activates Row Level Security at the database engine layer.

We chose the **shared multi-tenant database**. We rejected database-per-customer for version 1 because managing N separate databases multiplies connection pools, schema migrations, backup verification jobs, and background worker polling across every onboarded tenant—driving up fixed operational cost and failing small 50-user pilot economics.

The **major trade-off** we accept is blast radius and noisy-neighbour coupling: in SQLite today, isolation depends on disciplined application `WHERE` clauses tested by our golden leak gate, and heavy load or corruption on one database affects every organisation until we migrate to PostgreSQL with Row Level Security.

Finally, we will **revisit this decision** as soon as we observe one of three measurable triggers: an Enterprise customer contractually requires physical single-tenant database isolation or regional data pinning; one tenant's workload degrades p95 latency past our three-second target for other tenants; or per-tenant point-in-time recovery becomes a routine operational need. Thank you."

---

## 2. Strongest Counterargument & Technical Response

### Challenging Counterargument (from a Proponent of Database-per-Customer)
> *"Putting every customer's confidential HR and finance policies in one shared database is reckless. One developer forgetting a `WHERE tenant_id = ?` clause in a new SQL query—or a bug in your cache key—exposes Company A's sensitive documents to Company B. If each customer had their own physical database and connection string, a cross-tenant SQL leak would be structurally impossible, and deleting or restoring one customer's data would be a single file or instance operation instead of risky multi-table deletes."*

### Technically Convincing Response
"That is the strongest argument for database-per-customer—it eliminates shared-table query bugs by construction. Here is why our design addresses that exact risk without taking on N-database operational sprawl prematurely:

1. **Database-enforced isolation without N databases:** The weakest part of a shared database is relying solely on application `WHERE` clauses. That is why PolicyDesk treats SQLite as a single-host stepping stone ([ADR 2](adr/0002-sqlite-first.md)) and already has a tested PostgreSQL **Row Level Security** schema ([`db/postgres/schema_rls.sql`](../db/postgres/schema_rls.sql)) using `FORCE ROW LEVEL SECURITY` and a non-superuser role (`policydesk_app`). Even if a developer writes a query that completely omits `WHERE tenant_id = ?`, PostgreSQL evaluates `USING (tenant_id = current_setting('app.tenant_id', true))` and returns zero rows by default—giving us engine-level isolation inside a single schema.
2. **Application query mistakes are caught earlier in CI:** Every repository function runs parameterized SQL scoped by `tenant_id`, and our release gate (`NFR-AI-07`) blocks any build if even one cross-tenant or cross-department leak occurs across 50+ golden cases and automated repo/RAG isolation tests.
3. **Cache isolation still requires discipline either way:** Even with separate databases, a shared Redis or in-memory cache can still leak across tenants unless keys include `(tenant_id, readable_departments)`—which `app/cache.py` and `app/rag.py` already enforce and test (`NFR-SEC-02`).
4. **Operational reliability matters for security too:** With a four-person team, running 100 separate databases means 100 migration runs, 100 backup schedules, and 100 connection pools—where a partially failed migration or missed backup on database #73 creates its own outage and compliance risk. A single shared database with PostgreSQL RLS gives us strong engine-level isolation *plus* one tested migration and backup path, while keeping the door cleanly open to spin out dedicated single-tenant PostgreSQL instances for Enterprise customers who specifically pay for physical isolation."
