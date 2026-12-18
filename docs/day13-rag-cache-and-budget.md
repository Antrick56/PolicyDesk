# Day 13 — RAG Pipeline, Caching, Token Budget, and Cost Management

This document records the Day 13 implementation of [`app/cache.py`](../app/cache.py), [`app/cost.py`](../app/cost.py), and [`app/rag.py`](../app/rag.py).

---

## 1. RAG Processing Workflow ([`app/rag.py`](../app/rag.py))

`RagService.ask(user, question)` executes the following sequence in strict order:

1. **Validate question:** `check_question(question, settings.max_question_chars)` trims whitespace and enforces length bounds (`NFR-SEC-06`).
2. **Mask PII:** `mask_pii(question)` masks `EMAIL`, `PAN`, 12-digit `ID_NUMBER`, and `PHONE` before model calls or database logging (`NFR-PRV-01`).
3. **Screen prompt injection:** `looks_like_injection(safe_question)` returns `Answer("blocked", BLOCKED)` immediately with zero model calls (`NFR-AI-03`).
4. **Access-controlled retrieval (`RagService.find`):** Loads only chunks permitted for `user` (`repo.readable_chunks`, scoped by `tenant_id`, readable departments, and `embedder.name`), drops any poisoned chunks matching `looks_like_injection`, embeds the query (falling back to keyword-only search if embedding fails), and runs hybrid search (`search`).
5. **No-match gate:** If `find` returns `[]`, returns `Answer("not_found", NOT_FOUND)` without calling the LLM (`FR-04`).
6. **Tenant corpus & budget lookup:** Reads `repo.corpus_version(conn, user.tenant_id)` and `tokens_this_month(conn, user.tenant_id, self.clock())`.
7. **Secure cache lookup:** Computes `cache_key(...)` and returns a cached `Answer` (with `cached=True`, `input_tokens=0`, `output_tokens=0`) on hit (`NFR-PERF-02`).
8. **Monthly budget gate:** If `used >= settings.monthly_token_budget`, skips the LLM call and enters degraded mode (`NFR-COST-01`).
9. **LLM generation:** Sends `system_prompt(self.canary)` and `build_user_message(question, hits)` (wrapping `<source>` and `<question>` with `escape_data`) to `self.model.complete(...)`. On `ProviderError`, returns degraded mode (`NFR-REL-04`).
10. **Output & citation validation:** Calls `check_answer(reply.text, len(hits), self.canary)`:
    - `"ok"`: attaches verified `Citation` objects, records token usage, caches the answer, and returns `"answered"`.
    - `"not_found"`: records token usage (`_spent`) and returns `"not_found"`.
    - `"rejected"` (missing/invalid citation, link, image, HTML, or canary leak): records token usage (`_spent`) and returns degraded passages instead of the unsafe output (`NFR-AI-02`).
11. **Usage, cost & latency persistence (`_record`):** Records every interaction in `interactions` with `cost_usd`, `input_tokens`, `output_tokens`, `prompt_version`, `model`, and `latency_ms` (`NFR-OBS-01`).

---

## 2. Cache-Key Structure & TTL/LRU Behavior ([`app/cache.py`](../app/cache.py))

### Mandatory Seven-Part Cache Key (`NFR-SEC-02`, `NFR-PERF-02`)
`RagService` calls `cache_key(...)` (SHA-256 over deterministic JSON via `json.dumps(parts, sort_keys=True)`) with:
1. `user.tenant_id` (organisation isolation)
2. `user.role == "admin"` (admin-only organisation-wide scope vs. department scope)
3. `sorted(user.readable_departments())` (department access group)
4. `question.lower()` (normalized question text)
5. `version` (`repo.corpus_version`, invalidating cached entries whenever any tenant document changes)
6. `PROMPT_VERSION` (`"answer-v1"`)
7. `self.model.name`

### `TTLCache` Behaviour
- Uses `OrderedDict[str, tuple[float, Any]]` guarded by `threading.Lock` and an injectable `clock` (default `time.monotonic`).
- Validates `ttl_seconds >= 0` (finite) and `max_items >= 1`.
- **Exact TTL expiration:** `get(key)` treats entries with `expires_at <= self.clock()` as expired, removes them, and returns `None`.
- **LRU eviction:** Cache hits (`get`) and writes (`put`) call `move_to_end(key)`; when `len(_items) > max_items`, `popitem(last=False)` evicts the least recently used entry.

---

## 3. Token Budget & Cost Calculation ([`app/cost.py`](../app/cost.py))

- **`cost_usd(input_tokens, output_tokens, settings)`:** Validates non-negative token counts and computes:
  $$\frac{\text{input\_tokens} \times \text{price\_input\_per\_million} + \text{output\_tokens} \times \text{price\_output\_per\_million}}{1{,}000{,}000}$$
- **`month_start(now)`:** Computes the UTC timestamp of day 1 at `00:00:00` for the month containing `now`.
- **`tokens_this_month(conn, tenant_id, now)`:** Sums `COALESCE(SUM(input_tokens + output_tokens), 0)` from `interactions` filtered strictly by `tenant_id = ? AND created_at >= month_start(now)`.

---

## 4. Prompt-Injection Protection, Citation Validation & Degraded Mode

- **Prompt & delimiter isolation:** `system_prompt` instructs the model to treat `<source>` and `<question>` strictly as data, cite every fact (`[1]`), emit `NOT_FOUND` when unsupported, avoid links/images/HTML, and never repeat `canary`. `build_user_message` escapes `<` and `>` via `escape_data`.
- **Output validation:** `check_answer` rejects missing citations, out-of-range source numbers, URLs (`https?://`), Markdown images (`![`), HTML tags (`<[a-z/]`), and canary leaks (`NFR-AI-02`). Even rejected or `"not_found"` LLM replies record their billed `input_tokens`/`output_tokens` and `cost_usd` (`_spent`).
- **Degraded mode:** On monthly budget exhaustion, `ProviderError`, or rejected LLM output, `_degraded` returns `status="degraded"` with up to 240 characters per retrieved, access-filtered source chunk and matching `Citation` tuples (`NFR-REL-04`).

---

## 5. Cache Isolation Security Experiment (Observed Result)

During Day 13 verification, `user.tenant_id`, `user.role == "admin"`, and `sorted(user.readable_departments())` were temporarily removed from `cache_key(...)` in [`app/rag.py`](../app/rag.py):

- **Command:** `python -m pytest tests/test_rag.py`
- **Observed result:** **`1 failed, 12 passed`** (`FAILED tests/test_rag.py::test_cache_is_not_shared_across_access_groups`, `AssertionError: assert 2 == 3` — `farid` in `finance` was erroneously served `asha`'s cached `engineering` response).
- **Restoration:** Immediately restored all three access-control fields to `cache_key(...)` and re-ran `python -m pytest tests/test_rag.py` -> **`13 passed`**.
