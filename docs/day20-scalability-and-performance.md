# Day 20 — Scalability, Background Jobs, and Load Testing

This document records the Day 20 rebuild of [`app/jobs.py`](../app/jobs.py) and [`app/worker.py`](../app/worker.py), observed load-test experiments (`scripts/load_test.py`), Little's Law throughput analysis, and scaling/consistency drill notes.

---

## 1. Background Job Queue & Worker Design

- **[`app/jobs.py`](../app/jobs.py) (`JobQueue`):**
  - **Deduplication (`enqueue`):** Computes a SHA-256 `dedupe_key` over `kind` and canonical sorted JSON payload (`ON CONFLICT (tenant_id, dedupe_key) DO NOTHING`), preventing duplicate queued/running jobs while letting `'done'` or `'dead'` jobs re-run if re-submitted.
  - **Crash-safe claiming (`claim`):** Executes inside one `BEGIN IMMEDIATE` write transaction (`db.session(write=True)`), reclaiming stale `'running'` jobs older than `STALE_SECONDS = 300` back to `'queued'` (or `'dead'` if `attempts >= max_attempts`), then claiming one ready job (`status = 'queued' AND run_after <= now`) and incrementing `attempts`.
  - **Exponential backoff & dead-lettering (`fail`):** Retries failed jobs with `delay = 5 * 2 ** attempts` seconds and marks jobs `'dead'` (storing `type(error).__name__[:200]`) once `attempts >= max_attempts` (`3`).
- **[`app/worker.py`](../app/worker.py):** Polls `JobQueue.claim()`, runs `ingest_document` for `kind == "ingest"`, marks completion via `complete()`, and catches per-job exceptions via `fail()` so one failing job never halts the worker.

---

## 2. Live Load Test Results (`OFFLINE_DELAY_MS=800`, 300 Requests)

Executed against `uvicorn app.main:create_app --factory --no-access-log` on `http://127.0.0.1:8000` with `RATE_LIMIT_PER_MINUTE=100000`, `MONTHLY_TOKEN_BUDGET=100000000`, and `OFFLINE_DELAY_MS=800`:

| Test (`--requests 300`) | Concurrency | Throughput | p50 | p95 | p99 | Errors | Gate (`p95 <= 3000 ms`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `800 ms`, `unique=True` | `10` | `11.2 req/s` | `879 ms` | `965 ms` | `1028 ms` | `0` | **PASS** |
| `800 ms`, `unique=True` | `40` | `39.4 req/s` | `883 ms` | `1258 ms` | `2391 ms` | `0` | **PASS** |
| `800 ms`, `unique=True` | `100` | `40.1 req/s` | `2145 ms` | `2557 ms` | `2816 ms` | `0` | **PASS** |
| `800 ms`, `unique=False` (cold cache) | `100` | `55.5 req/s` | `988 ms` | `3035 ms` | `4152 ms` | `0` | **FAIL** |
| `800 ms`, `unique=False` (warm cache) | `100` | `72.2 req/s` | `736 ms` | `2516 ms` | `3300 ms` | `0` | **PASS** |

### Three-Sentence Explanation of the Numbers

1. Because Starlette dispatches synchronous `RagService.ask` calls on AnyIO's default 40-thread pool and each uncached request holds a thread for ~`0.88 s` (`800 ms` simulated model delay plus retrieval and SQLite logging), Little's Law ($40 / 0.88 \approx 45\text{ req/s}$) caps server throughput right around the **`39.4`–`40.1 req/s`** ceiling observed at concurrencies `40` and `100`.
2. Raising client concurrency from `40` to `100` cannot add worker threads, so the extra 60 concurrent callers queue for a thread and push median latency (`p50`) from `883 ms` to `2145 ms` and `p95` from `1258 ms` to `2557 ms`.
3. Repeating the same question at concurrency `100` triggers a cold-cache stampede on the first burst (`p95 3035 ms`) while early threads still sleep `800 ms`, whereas once warmed (`p50 736 ms`, `p95 2516 ms`, `72.2 req/s`) responses bypass the model and remain bounded mostly by SQLite `BEGIN IMMEDIATE` write serialization when logging `interactions`.

---

## 3. Drill Notes (100,000 Users & Stale Data)

### 1. Scaling Step-by-Step for 100,000 Users (`~10x` Base Load)

Using [docs/capacity-and-pricing.md](capacity-and-pricing.md), 100,000 users (~20% DAU, 5 questions/day) generate `100,000` questions/day, ~`20.8` burst req/s, and ~`41.7` in-flight 2s model calls—changing one architectural box at a time only when its trigger fires:

| Order | Change | Measurable Trigger |
| --- | --- | --- |
| 1 | Move from SQLite full-scan search to **PostgreSQL with `pgvector` (or a vector index)** | Search latency exceeds `100 ms` or chunk count approaches `5,000` (observed `103.1 ms` at `1,000` chunks and `955.7 ms` at `10,000` chunks in `scripts.bench_retrieval`) |
| 2 | Add a **second app server** + move database to **PostgreSQL** and cache/rate-limits to **Redis** | Single-host CPU/availability ceiling or need for zero-downtime rolling deploys (`NFR-AVL-01` `99.5%`) |
| 3 | Switch to an **async model client** (e.g., `httpx` async) + horizontally scaled stateless app servers behind a load balancer | Thread-pool saturation from in-flight LLM waits (`~42` concurrent calls at 100k users exceeds a single 40-thread sync pool) |
| 4 | Move large documents/artifacts to **object storage + managed queue** (e.g., S3 + SQS/Redis Streams) | Ingestion volume outgrows local disk or SQLite `jobs` polling latency |
| 5 | Extract independent services or adopt **Kubernetes** | Multiple engineering teams contend on one deployment cadence or workloads need independent autoscaling |

### 2. Where Users Can See Stale Data with Caches and Replicas

- **Answer cache (`TTLCache` / Redis):** If a policy document changes or an employee's department/role is modified without incrementing `corpus_version` or embedding user rights in the cache key (or until the `300 s` TTL expires), cached Q&A replies can reflect old document text or old access rights.
- **Database read replicas (replication lag):** After an administrator publishes a policy, a user updates/erases data (`DELETE /api/me/data`), a user creates a ticket, or an admin revokes access/locks an account, immediate subsequent reads routed to an asynchronous read replica can temporarily return pre-write rows (or miss newly created tickets).
- **In-process ML model / static caches:** Reloading an updated `triage.joblib` (`@lru_cache` in `load_triage`) or deploying updated frontend assets behind a CDN/edge cache can serve stale predictions or stale static files across separate server instances until caches/workers refresh.
