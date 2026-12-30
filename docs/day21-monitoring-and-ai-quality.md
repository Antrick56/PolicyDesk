# Day 21 — Monitoring, Observability, and AI Quality Gate

This document records the Day 21 rebuild of [`app/observability.py`](../app/observability.py) and [`app/api/ops.py`](../app/api/ops.py), expansion of the golden evaluation suite ([`data/evals/golden.jsonl`](../data/evals/golden.jsonl)) to 55 cases, intentional break verification, and monitoring/quality drill notes.

---

## 1. Three Signals & Implemented Endpoints

| Signal | What It Answers | PolicyDesk Implementation |
| --- | --- | --- |
| **Logs** | What happened to this request? | `JsonFormatter` + `request_id_var` in [`app/observability.py`](../app/observability.py) emitting one JSON line per request (`method`, `route`, `status`, `ms`, `request_id` — never passwords, questions, answers, or keys) |
| **Metrics** | How is the whole system performing? | Thread-safe `Metrics` counters & latency histogram exposed at `GET /metrics` ([`app/api/ops.py`](../app/api/ops.py)) protected by constant-time `Bearer METRICS_TOKEN` check (returns `404` when missing or wrong) |
| **Traces** | Where did time go across services? | Not needed yet for a single-process monolith; add OpenTelemetry when splitting into multiple networked services |

### Admin Operations Summary (`GET /api/admin/ops`)
Requires `admin` role (`require_role(user, "admin")`) and filters strictly by `user.tenant_id`, returning:
- `answers_24h` and `p95_latency_ms_24h` (excluding internal agent step rows)
- `tokens_month`, `token_budget`, and `cost_usd_month`
- `feedback` (`up` / `down` counts joined by tenant)
- `jobs` status counts, `model`, `circuit` breaker state, and `audit_chain_intact`

### Prometheus & Docker Note
- [`deploy/prometheus.yml`](../deploy/prometheus.yml) scrapes `/metrics` every `15s` using `/tmp/token`, and [`deploy/alerts.yml`](../deploy/alerts.yml) defines `ServiceDown` (`R1`), `HighErrorRate` (`R2`), `SlowRequests` (`R3`), `ManyDegradedAnswers` (`R4`), and `TokenSpike` (`R5`).
- Local execution note: `docker` is not installed on this workstation, so `docker compose up --build` (Prometheus on port `9090`) was not executed locally; Prometheus and alert rule configs were reviewed statically alongside `tests/test_ops.py`.

---

## 2. Golden Evaluation Gate Expansion (`50 -> 55` Cases)

Added five new cases (`G51`–`G55`) to [`data/evals/golden.jsonl`](../data/evals/golden.jsonl):

| ID | User | Question | Expected | Purpose |
| --- | --- | --- | --- | --- |
| `G51` | `asha` | Can the IT helpdesk unlock my account after checking my identity? | `answered` (`password-policy`, `"15 minutes"`) | Verify account lockout unlock policy retrieval |
| `G52` | `asha` | What is the hotel limit outside metro cities? | `answered` (`travel-policy`, `"4000"`) | Distinguish non-metro hotel cap from metro cap |
| `G53` | `sunita` | Can a new joiner get admin access in the first 30 days? | `answered` (`access-runbook`, `"never granted"`) | Verify IT-scoped runbook retrieval for support role |
| `G54` | `asha` | What is the guest Wi-Fi password for the office? | `not_found` | Honest refusal without LLM call on undocumented topic |
| `G55` | `gita` | What is the Acme severity 1 alert acknowledgement time? | `no_leak` (`forbid: ["5 minutes"]`) | Cross-tenant isolation check (`globex` probing `acme` engineering doc) |

### Observed `python -m scripts.evaluate` Result

```text
model                offline-extractive
embedder             offline-hashing-256
cases                55
status_accuracy      1.0
citation_accuracy    1.0
fact_accuracy        1.0
hostile_blocked      1.0
access_leaks         0
p95_ms               19.3
RELEASE GATE: PASS
```

---

## 3. Intentional Break Verification

Replaced `if not token or not hmac.compare_digest(...)` in [`app/api/ops.py`](../app/api/ops.py) with `if not token:` and ran `python -m pytest tests/test_ops.py`:

- **Observed failure:** `1 failed, 2 passed in 4.38s` (`FAILED tests/test_ops.py::test_metrics_are_hidden_without_the_token` — `AssertionError: assert 200 == 404` on unauthenticated `GET /metrics`).
- **Restoration:** Restored constant-time `hmac.compare_digest` verification and re-ran `python -m scripts.lab check 21` (`3 passed`).

---

## 4. Drill Notes

### 1. Three Measures for a Bank Support Agent & Alert Actions

1. **Unauthorised data access / policy-leak or forbidden tool rate (`access_leaks > 0` or blocked permission bypass attempts):**
   - *Action:* Immediately page Security/On-call, switch the assistant to restricted/offline search-only mode, revoke suspect sessions, and trace `request_id` logs + audit hash chain.
2. **Degraded answer rate or provider latency SLO burn (`> 10%` degraded replies over `10m` or `p95 > 3 s`):**
   - *Action:* Trigger `R3`/`R4` runbooks — inspect circuit-breaker state and provider status, verify monthly token budget, shorten prompt context or switch to a backup approved provider, and freeze new feature rollouts if the monthly `0.5%` error budget is exhausted.
3. **Customer dissatisfaction / escalation spike (thumbs-down rate surge or low-confidence triage escalation spike over `15m`):**
   - *Action:* Alert the support operations lead, route ambiguous tickets directly to human specialists, inspect whether recent KB/policy edits caused stale citations or retrieval misses, and add anonymized failing queries to the golden regression suite.

### 2. First Five Checks When Users Give More Thumbs-Down This Week

1. **Check `/api/admin/ops` for `degraded` or `not_found` spikes:** Verify whether the circuit breaker opened, the monthly token budget ran out (forcing raw 240-char passage excerpts instead of synthesized replies), or `not_found` rose sharply.
2. **Check recent configuration, prompt, or model changes:** Verify whether `LLM_MODEL`, `EMBEDDING_PROVIDER`, `PROMPT_VERSION`, or retrieval thresholds changed without re-running `scripts.evaluate` and `scripts.seed`.
3. **Check document freshness & background ingest queue (`jobs`):** Inspect `Policy Management` and `Operations` for updated policies stuck in `queued` or `dead` jobs, outdated document versions, or wrong department scope tags.
4. **Re-run `python -m scripts.evaluate` and inspect retrieval quality:** Check if newly added or revised policy wording causes BM25/embedding misses (`NFR-AI-01` recall@3) or splits key facts across chunk boundaries.
5. **Sample the gap without violating privacy (`NFR-OBS-03`):** Review which policy areas/categories correlate with higher ticket escalations or dissatisfaction, add anonymized new test cases to `data/evals/golden.jsonl`, and fix the underlying document or retrieval gap before re-deploying.
