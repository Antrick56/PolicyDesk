# ADR 8: Shared multi-tenant database with tenant isolation

Status: accepted

## Context
PolicyDesk serves multiple organisations (`tenant_id`, e.g., `acme`, `globex`) and enforces strict zero-leak isolation across organisations and departments (`FR-02`, `FR-09`, `FR-10`, `NFR-SEC-02`), while keeping version 1 simple to run, migrate, back up, and monitor ([ADR 1](0001-modular-monolith.md), [ADR 2](0002-sqlite-first.md)). We must choose how tenant data is partitioned in storage.

## Options
1. **Shared database with tenant-scoped isolation:** One database schema storing all organisations, where every business query filters by `tenant_id` (and `readable_departments`), backed by PostgreSQL Row Level Security (`FORCE ROW LEVEL SECURITY`, [`db/postgres/schema_rls.sql`](../../db/postgres/schema_rls.sql)) when scaling beyond SQLite.
   - *Benefits:* Single migration pipeline, single backup/restore workflow (`NFR-REL-06`), low fixed infrastructure cost per tenant, and simple cross-system operations monitoring (`FR-15`).
   - *Disadvantages:* A missing `tenant_id` filter in code (prior to RLS) risks cross-tenant exposure; large tenants share I/O and storage ("noisy neighbour"); per-tenant backup restore or data residency is harder.
2. **One database per organisation:** Provision a separate SQLite file or PostgreSQL database/cluster per customer.
   - *Benefits:* Physical storage isolation, trivial per-customer deletion/restore, and natural support for customer-specific data residency.
   - *Disadvantages:* Connection-pool sprawl, N-times migration orchestration (`NFR-MNT-02`), higher minimum fixed cost for small 50-user pilots, and complex global monitoring/background worker scheduling.

## Decision
Use a **shared multi-tenant database** with mandatory `tenant_id` scoping on every repository query and cache key (`app/repo.py`, `app/cache.py`), paired with **PostgreSQL Row Level Security** (`db/postgres/schema_rls.sql`) as the database-enforced second lock upon migrating from SQLite.

## Consequences
- **Positive:** One schema migration path, one backup/restore target, and minimal fixed overhead per onboarded organisation.
- **Negative:** No physical per-tenant DB isolation in SQLite; noisy-neighbour contention if one organisation ingests or queries heavily.
- **Cost:** Keeps fixed database cost near zero for pilots (`NFR-COST-02`, `docs/PRD.md` pricing plans) instead of multiplying DB instances by customer count.
- **Reliability:** Simplifies atomic backups and `RPO <= 1h / RTO <= 4h` drills (`NFR-REL-06`), though a single DB outage affects all tenants together.
- **Security:** Current SQLite deployment relies on tested repository `WHERE tenant_id = ?` filters and golden-gate leak tests (`NFR-AI-07`, `NFR-SEC-02`); moving to PostgreSQL adds database-level RLS (`db/postgres/schema_rls.sql`) so a missed query filter still returns zero rows.
- **Operational:** Onboarding a new organisation requires only inserting a tenant row rather than provisioning, migrating, and backing up new database instances.

## Revisit when
- An Enterprise customer contractually requires single-tenant physical database isolation or regional data pinning (`docs/PRD.md` open questions).
- A single tenant's query or ingestion load degrades p95 latency (`NFR-PERF-01` > 3 s) for other tenants.
- Per-tenant point-in-time recovery becomes a frequent operational requirement.
