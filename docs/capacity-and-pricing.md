# Capacity Planning, Cost Estimation, Pricing, and Availability — PolicyDesk 1.0

> **Status:** Design assumptions and analytical estimates (Day 4 baseline).  
> **Important:** All load, token, cost, availability, and recovery numbers in this document are **design targets and assumed model inputs**, not measured production telemetry.

---

## 1. Functional vs. Non-Functional Requirements

In PolicyDesk ([docs/PRD.md](PRD.md)):

- **Functional requirements (`FR-01` to `FR-15`)** define *what* the system does for users and administrators—for example, authenticating users (`FR-01`), enforcing role-based document access (`FR-02`), answering policy questions with citations (`FR-03`), and creating support tickets only after explicit confirmation (`FR-05`).
- **Non-functional requirements (`NFR-*`)** define *how well* the system operates under load, failure, security pressure, and cost constraints—including throughput and capacity estimation (`NFR-PERF-03`), latency (`NFR-PERF-01`), monthly availability (`NFR-AVL-01`), backup recovery objectives (`NFR-REL-06`), and unit cost/pricing discipline (`NFR-COST-02`).

Capacity planning, unit economics, availability, and recovery targets connect directly to these NFRs so architectural decisions and pricing are grounded in explicit quantitative assumptions before production traffic arrives.

---

## 2. Capacity Estimation Formulas

Implemented purely (no file I/O, database access, or network calls) in [`app/capacity.py`](../app/capacity.py) using the `Load` frozen dataclass and `estimate(load: Load) -> dict[str, float]`. Internal arithmetic uses full floating-point precision; rounding is applied only for display.

1. **Questions per day:**
   $$\text{questions\_per\_day} = \text{users} \times \text{daily\_active\_share} \times \text{questions\_per\_active\_user}$$
2. **Average requests per second** (over an 86,400-second day):
   $$\text{average\_per\_second} = \frac{\text{questions\_per\_day}}{86{,}400}$$
3. **Peak requests per second** (over a 3,600-second peak hour):
   $$\text{peak\_per\_second} = \frac{\text{questions\_per\_day} \times \text{peak\_hour\_share}}{3{,}600}$$
4. **Burst requests per second:**
   $$\text{burst\_per\_second} = \text{peak\_per\_second} \times \text{burst\_factor}$$
5. **Model calls after caching:**
   $$\text{calls} = \text{questions\_per\_day} \times (1 - \text{cache\_hit\_share})$$
6. **Model calls in flight (Little's Law, $L = \lambda \times W$):**
   $$\text{model\_calls\_in\_flight} = \text{burst\_per\_second} \times (1 - \text{cache\_hit\_share}) \times \text{model\_seconds}$$
   Under Little's Law, the average number of concurrent requests in progress ($L$) equals the effective cache-miss arrival rate ($\lambda = \text{burst\_per\_second} \times (1 - \text{cache\_hit\_share})$) multiplied by the mean time each model request occupies the server ($W = \text{model\_seconds}$).
7. **Token volume per day:**
   $$\text{input\_tokens\_per\_day} = \text{calls} \times \text{input\_tokens}$$
   $$\text{output\_tokens\_per\_day} = \text{calls} \times \text{output\_tokens}$$
8. **Model cost per day and per month** (using a 30-day month and per-million-token pricing):
   $$\text{model\_cost\_per\_day} = \frac{\text{input\_tokens\_per\_day} \times \text{price\_input\_per\_million} + \text{output\_tokens\_per\_day} \times \text{price\_output\_per\_million}}{1{,}000{,}000}$$
   $$\text{model\_cost\_per\_month} = \text{model\_cost\_per\_day} \times 30$$

---

## 3. Load Assumptions (`Load` Defaults)

| Parameter | Default Value | Classification | Notes |
| --- | --- | --- | --- |
| `users` | `10,000` | Assumed | Total registered employee seats |
| `daily_active_share` | `0.20` (20%) | Assumed | 2,000 active users on a typical day |
| `questions_per_active_user` | `5` | Assumed | Mean questions per active user per day |
| `peak_hour_share` | `0.15` (15%) | Assumed | Share of daily volume occurring in the busiest hour |
| `burst_factor` | `5` | Assumed | Short-term spike multiplier over the peak-hour average |
| `input_tokens` | `3,000` | Assumed | Prompt + retrieved context + question tokens (long-context baseline) |
| `output_tokens` | `500` | Assumed | Generated answer + citations tokens (long-context baseline) |
| `model_seconds` | `2.0` s | Assumed | Mean model response latency per call |
| `cache_hit_share` | `0.0` (0%) | Assumed | Baseline without response caching |
| `price_input_per_million` | `\$0.30` | Assumed | Reference model input token price per 1M tokens |
| `price_output_per_million` | `\$2.50` | Assumed | Reference model output token price per 1M tokens |

---

## 4. Base Capacity Results (10,000 Users, Long Context, No Cache)

Command: `python -m scripts.capacity`

| Metric | Result (Displayed) |
| --- | --- |
| Questions/day | `10,000.00` |
| Average requests/sec | `0.12` |
| Peak requests/sec | `0.42` |
| Burst requests/sec | `2.08` |
| Model calls in flight | `4.17` |
| Input tokens/day | `30,000,000.00` |
| Output tokens/day | `5,000,000.00` |
| Model cost/day | `\$21.50` |
| Model cost/month | `\$645.00` |

---

## 5. Optimized Scenario Results (Short Context + 30% Cache)

Assumptions changed from base: `input_tokens = 900`, `output_tokens = 150`, `cache_hit_share = 0.30` (all other defaults retained).

Command: `python -m scripts.capacity --input-tokens 900 --output-tokens 150 --cache-hit-share 0.3`

| Metric | Result (Displayed) |
| --- | --- |
| Questions/day | `10,000.00` |
| Average requests/sec | `0.12` |
| Peak requests/sec | `0.42` |
| Burst requests/sec | `2.08` |
| Model calls in flight | `2.92` |
| Input tokens/day | `6,300,000.00` |
| Output tokens/day | `1,050,000.00` |
| Model cost/day | `\$4.51` (exact: `\$4.5150`) |
| Model cost/month | `\$135.45` |

Shortening context/output by 70% (`3,000 -> 900` input, `500 -> 150` output) and serving 30% of questions from cache reduces monthly model cost from `\$645.00` to `\$135.45` (~79% reduction) and reduces burst model concurrency from `4.17` to `2.92` calls in flight.

---

## 6. High-Load Drill Results (100,000 Users)

Command: `python -m scripts.capacity --users 100000`

| Metric | Base (10,000 Users) | High-Load (100,000 Users) | Scaling Factor |
| --- | --- | --- | --- |
| Questions/day | `10,000.00` | `100,000.00` | `10x` |
| Average requests/sec | `0.12` | `1.16` | `10x` |
| Peak requests/sec | `0.42` | `4.17` | `10x` |
| Burst requests/sec | `2.08` | `20.83` | `10x` |
| Model calls in flight | `4.17` | `41.67` | `10x` |
| Input tokens/day | `30,000,000.00` | `300,000,000.00` | `10x` |
| Output tokens/day | `5,000,000.00` | `50,000,000.00` | `10x` |
| Model cost/day | `\$21.50` | `\$215.00` | `10x` |
| Model cost/month | `\$645.00` | `\$6,450.00` | `10x` |

### High-Load Scaling Analysis

- **Why model cost increases 10x:** `questions_per_day` scales linearly with `users`, and with constant `cache_hit_share`, `input_tokens`, `output_tokens`, and token unit prices, both token volume and model cost increase by the exact same `10x` factor (`\$645.00 -> \$6,450.00/month`).
- **How user count affects daily questions and model cost:** Each additional user adds `daily_active_share * questions_per_active_user` (`1.0` question/day under defaults), proportionally increasing daily requests, concurrency, and variable LLM spend.
- **How token counts affect model cost:** Every model invocation pays linearly for `input_tokens` and `output_tokens` (with output tokens costing ~8.3x more per token than input tokens under the assumed prices). Trimming unused prompt context and bounding reply length yields direct proportional savings on *every* model call.
- **How cache hits reduce model calls and cost:** Cached answers bypass the LLM completely (`calls = questions * (1 - cache_hit_share)`), reducing token spend and `model_calls_in_flight` by `cache_hit_share` (30% cache hits cuts model cost and concurrency by 30%).
- **Which optimization to consider first and why:** **Shortening context and bounding output tokens should be prioritised first**, because it cuts cost by 70% (`\$645.00 -> \$193.50/month` at 10k users, or `\$6,450.00 -> \$1,935.00/month` at 100k users) across *all* requests—including unique questions that miss the cache—and improves latency. Response caching (`NFR-PERF-02`) should then be layered on top to capture repeated policy questions (cutting `\$193.50 -> \$135.45/month` at 30% hit rate) while strictly isolating cache keys by organisation and department (`NFR-SEC-02`).

---

## 7. Pricing Formula and Scenario Comparison

Implemented in `price_per_user(model_month, fixed_month, users, gross_margin)` in [`app/capacity.py`](../app/capacity.py) and executed via `python -m scripts.pricing` ([`scripts/pricing.py`](../scripts/pricing.py)).

### Formulas

$$\text{cost\_per\_user} = \frac{\text{model\_month} + \text{fixed\_month}}{\text{users}}$$

$$\text{price\_per\_user} = \frac{\text{cost\_per\_user}}{1 - \text{gross\_margin}}$$

### Reference Scenario Comparison

Reference assumptions: `10,000` users, **assumed** fixed operating cost of `\$600/month` (example assumption for hosting, database, monitoring, backups, and support tooling—not a measured production bill), and target gross margin of `70%` (`0.70`).

| Scenario | Model Cost/Month | Cost/User/Month | Price/User/Month (70% Margin) |
| --- | --- | --- | --- |
| Long context, no cache | `\$645.00` | `\$0.1245` | `\$0.4150` |
| Short context (`900` in / `150` out) | `\$193.50` | `\$0.0794` | `\$0.2645` |
| Short context + 30% cache | `\$135.45` | `\$0.0735` | `\$0.2451` |

### Unit Economics Explanation

- **Model cost vs. fixed operating cost:** Model cost is *variable* (scales with questions, tokens, and cache miss rate), whereas fixed cost (`\$600/month` assumed) covers always-on infrastructure (compute, database, monitoring, backups). At `10,000` users with short context + cache, fixed cost (`\$0.0600/user`) dominates variable model cost (`\$0.0135/user`); for smaller customers (e.g., 50-user pilot), fixed cost per user is much higher and must be recomputed per plan ([docs/PRD.md](PRD.md)).
- **Cost per user:** Total monthly operating cost (variable + fixed) divided across active paying seats.
- **Gross margin:** The fraction of revenue retained after direct service delivery costs: $(\text{price} - \text{cost}) / \text{price} = 70\%$.
- **Why price is higher than cost:** A SaaS business must fund engineering, HR/support operations, security maintenance, sales, and customer support out of gross profit; pricing at `cost / (1 - 0.70)` (i.e., `cost / 0.30`) ensures sustainable operations rather than breaking even on raw infrastructure alone.
- **Why customer value must exceed proposed price:** Customers will only adopt and renew PolicyDesk if the time saved by employees and HR/support teams (faster policy answers, fewer repetitive HR/IT tickets) clearly exceeds `\$0.25–\$0.42/user/month` (or the small-customer equivalent).

---

## 8. Availability Targets

| Term | Target | Approximate Monthly Downtime (30 Days = 43,200 min) |
| --- | --- | --- |
| Availability (PolicyDesk target, `NFR-AVL-01`) | `99.5%` | Approximately `3.6 hours` (`216 minutes`) |
| Availability comparison | `99.9%` | Approximately `43 minutes` (`43.2 minutes`) |

- **Availability:** The percentage of scheduled time that the service is operational and able to serve user requests successfully.
- **Target vs. measured performance:** `99.5%` is a **design target** specified in `NFR-AVL-01`, not an already-achieved production SLA. Actual availability must be measured continuously via `/healthz`, `/readyz`, and external uptime monitoring.

---

## 9. RPO and RTO Definitions

| Metric | Target (`NFR-REL-06`) | Definition |
| --- | --- | --- |
| **RPO** (Recovery Point Objective) | `1 hour` | Maximum acceptable amount of recent data loss measured backwards from an incident (e.g., hourly backups limit potential data loss to at most 1 hour of changes). |
| **RTO** (Recovery Time Objective) | `4 hours` | Maximum acceptable elapsed time from a failure declaration until the service is restored and operational again. |

As documented in [docs/runbook.md](runbook.md), `python -m scripts.backup` verifies backup creation and restore integrity into a temporary copy; achieving `RPO <= 1 hour` and `RTO <= 4 hours` in production requires scheduling hourly off-instance backups and practicing the restore procedure on target infrastructure.

---

## 10. Architecture and Server-Sizing Defence

**Question:** *"How many servers do you need?"*

1. **Estimate workload first, rather than guessing:** Under the 10,000-user base scenario, PolicyDesk sees `10,000` questions/day (`0.12` req/s average), `0.42` req/s in the peak hour, and `2.08` req/s during short bursts.
2. **Account for model latency via Little's Law:** At `2.08` burst req/s and `2.0` s average model response time (with 0% cache hits), there are only `~4.17` model calls in flight concurrently (`~2.92` with 30% caching). Most of that 2-second wait is network/I/O waiting on the external LLM provider, not local CPU saturation.
3. **Baseline capacity (1 small server):** A single modest web/worker instance can handle ~2 req/s and ~4 concurrent model calls for the initial 10,000-user workload, keeping deployment simple (modular monolith with SQLite as in [docs/architecture.md](architecture.md)).
4. **High availability (2 servers with shared state):** Once availability or zero-downtime deploys require redundancy, run **two application instances** behind a load balancer—but only *after* moving from local SQLite and in-memory rate-limit/cache state to a shared database and cache (PostgreSQL + Redis, step 2 of [docs/architecture.md](architecture.md)). Running two app servers against unshared local SQLite files would cause split-brain state.
5. **Confirm via load testing:** These figures are back-of-the-envelope estimates from assumed inputs (`NFR-PERF-03`); final server count and concurrency limits must be confirmed with load testing against real hardware and real LLM latency (`NFR-PERF-01`).

---

## 11. Limitations and Assumptions

- **No measured production data:** Traffic shares (`20%` DAU, `15%` peak hour, `5x` burst), token sizes (`3,000/500` and `900/150`), model latency (`2.0 s`), cache hit share (`30%`), and fixed operating cost (`\$600/month`) are analytical assumptions.
- **30-day month convention:** Monthly model cost multiplies daily cost by `30` days.
- **Linear scaling assumption:** The 100,000-user drill scales request and token metrics linearly (`10x`); at `~20.83` burst req/s and `~41.67` concurrent model calls, synchronous threading, SQLite write contention, and vector-scan search latency (`NFR-PERF-04` at >5,000 chunks) become bottlenecks requiring the staged upgrades in [docs/architecture.md](architecture.md).
- **No fabricated benchmarks:** No synthetic load-test results are claimed here; `NFR-PERF-01` and `NFR-PERF-04` remain separate verification activities (`Load test` and `Benchmark`).

---

## 12. Verification Commands

Run from `D:\Year-4_PolicyDesk_Code_Pack\policydesk` with `.venv` active:

```powershell
python -m scripts.lab check 4
python -m scripts.capacity
python -m scripts.capacity --input-tokens 900 --output-tokens 150 --cache-hit-share 0.3
python -m scripts.capacity --users 100000
python -m scripts.pricing
python -m pytest -q
```
