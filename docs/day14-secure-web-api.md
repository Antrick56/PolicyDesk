# Day 14 — Secure Web API, Gateway Middleware, and Rate Limiting

This document records the Day 14 implementation of [`app/ratelimit.py`](../app/ratelimit.py) and [`app/main.py`](../app/main.py).

---

## 1. Day 14 Objectives

- Rebuild [`app/ratelimit.py`](../app/ratelimit.py) with a thread-safe, memory-bounded token-bucket `RateLimiter`.
- Rebuild [`app/main.py`](../app/main.py) with the `Gateway` security middleware, uniform JSON error handling, deterministic API route discovery, and static frontend mounting.
- Enforce request size limits (`413`), cookie CSRF protection (`403`), rate limits (`429`), security response headers, and request-ID observability without leaking secrets or internal stack traces.

---

## 2. Secure API Gateway Architecture

`create_app(services=None)` wires a Starlette application with:
1. `Gateway(BaseHTTPMiddleware)` wrapping **every** HTTP request and response.
2. `exception_handlers={AppError: handle_app_error}` converting domain exceptions (`AuthError`, `Forbidden`, `NotFound`, `Conflict`, `Invalid`, `RateLimited`, `ProviderError`) into uniform error JSON envelopes.
3. API routes discovered dynamically from `app/api/*`, followed by `StaticFiles` mounted at `"/"` when `web/dist` exists so API routes always take precedence.

### Request Lifecycle (`Gateway.dispatch`)
1. Generate a fresh 16-hex-character `request_id = secrets.token_hex(8)` and bind it to `request_id_var` (`contextvars.ContextVar`).
2. Run `Gateway.refuse(request, app_services)` before invoking downstream handlers:
   - Reject oversized or non-numeric `Content-Length` requests (`413 too_large`).
   - Enforce CSRF header check (`403 csrf_check`) on cookie-authenticated unsafe methods.
3. Execute `await call_next(request)` inside `try/except Exception`—unhandled exceptions log only `error_type` (never stack traces or secrets) and return `500 server_error`.
4. Increment Prometheus counters (`http_requests_total`) and latency histogram (`observe(seconds)`), mapping unknown paths to `"other"` so metric label cardinality stays bounded (`NFR-OBS-02`).
5. Emit one structured JSON log line containing `method`, `route`, `status`, `ms`, and `request_id`—never logging bodies, cookies, authorization headers, questions, or passwords (`NFR-OBS-03`).
6. Attach `SECURITY_HEADERS`, `X-Request-ID`, `Cache-Control: no-store` for `/api/*`, and `Strict-Transport-Security: max-age=31536000` when `settings.is_prod`.
7. Reset `request_id_var` in a `finally` block.

---

## 3. Rate-Limiting Algorithm & Token Bucket Refill ([`app/ratelimit.py`](../app/ratelimit.py))

`RateLimiter(per_minute: int, clock: Callable[[], float] = time.monotonic)`:

- **Validation:** Rejects `per_minute < 1` with `ValueError`.
- **Bucket parameters:** `capacity = float(per_minute)`, `refill_per_second = per_minute / 60`.
- **Token refill:** Each key starts at full burst `capacity`. On subsequent calls, tokens replenish continuously:
  $$\text{tokens} = \min(\text{capacity},\ \text{tokens} + \max(0.0,\ \text{now} - \text{last}) \times \text{refill\_per\_second})$$
- **Allow vs. throttle:** If `tokens >= 1`, consumes `1` token and returns `0`. Otherwise preserves partial fractional tokens and returns `max(1, math.ceil((1 - tokens) / refill_per_second))` seconds for `Retry-After` (`HTTP 429` via `RateLimited` in `app/api/auth.py` and `app/api/deps.py`).

### Thread Safety & Bounded Memory
- Every `check(key)` operation acquires `self._lock` (`threading.Lock`) so concurrent requests cannot double-spend the same token.
- Buckets live in an `OrderedDict[str, tuple[float, float]]` ordered by recency (`move_to_end`).
- Before inserting a new key when `len(self._buckets) >= 10_000`:
  1. All idle buckets (`now - seen >= 60.0` seconds) are deleted.
  2. If `>= 10_000` active buckets remain, oldest least-recently-seen buckets are evicted via `popitem(last=False)`, ensuring total stored buckets never exceed `10,000` even immediately after insertion.

---

## 4. Request Validation, CSRF, Security Headers & Observability

- **Request body size validation (`NFR-SEC-06`):** On non-safe methods (`POST`, `PUT`, `PATCH`, `DELETE`), `Gateway.refuse` inspects `Content-Length`. Any non-numeric value or value exceeding `settings.max_body_bytes` (default `64,000`) immediately returns `413` (`code="too_large"`). `app/api/deps.py:read_body` also enforces `max_body_bytes` on the actual body bytes.
- **CSRF protection (`NFR-SEC-07`):** Safe methods (`GET`, `HEAD`, `OPTIONS`) and explicit `Authorization` header requests bypass the cookie CSRF check. Cookie-authenticated unsafe requests must send `X-Requested-With: policydesk`; otherwise `Gateway.refuse` returns `403` (`code="csrf_check"`). Session cookies also set `HttpOnly` and `SameSite=Strict` (`Secure` in `prod`).
- **Security headers (`NFR-SEC-07`):** Every response receives:
  - `Content-Security-Policy`: `default-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
  - `X-Content-Type-Options`: `nosniff`
  - `Referrer-Policy`: `no-referrer`
  - `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`
  - `X-Request-ID`: 16-char per-request hex ID
  - `Cache-Control: no-store` on `/api/*`, plus HSTS in production.
- **Request IDs & error handling (`NFR-SEC-08`, `NFR-OBS-03`):** `error_response` returns `{"error": {"code": ..., "message": ..., "request_id": ...}}` with zero stack traces, SQL errors, or secrets.

---

## 5. Route Discovery & Static Frontend Serving

- **`discover_routes()`:** Iterates `sorted(pkgutil.iter_modules(app.api.__path__), key=lambda m: m.name)` deterministically across `app/api/*.py`, deduplicating any duplicate `(path, methods)` `Route` registrations.
- **Static frontend serving:** When `web/dist` exists, `create_app` appends `Mount("/", app=StaticFiles(directory=WEB, html=True))` *after* API routes, serving the React SPA safely while returning `404` for missing static assets and keeping `/api/*`, `/healthz`, `/readyz`, and `/metrics` ahead of the static mount.

---

## 6. Verification Commands and Observed Results

| Check | Command | Observed Result |
| --- | --- | --- |
| Rate limiter unit suite | Isolated Python verification script | `PHASE_2_RATELIMIT_VERIFIED` (burst, refill, retry, concurrency, idle cleanup, strict 10k cap) |
| Day 14 lab suite | `python -m scripts.lab check 14` | `23 passed in 10.87s` |
| API test suite | `python -m pytest tests/test_api.py -v` | `23 passed in 10.77s` |
| Gateway edge cases | Isolated `TestClient` check | `PHASE_3_GATEWAY_EDGE_CASES_VERIFIED` (bad `Content-Length` `413`, static `/` `200`, missing `404`, login `429`) |
| Full pytest suite | `python -m pytest` | `136 passed` |
| Lint & formatting | `ruff check .` & `ruff format --check .` | `All checks passed!`, `115 files already formatted` |
| Type checking | `mypy` | `Success: no issues found in 59 source files` |
| Release gate | `python -m scripts.evaluate` | `RELEASE GATE: PASS` (`50` cases, `0` leaks) |
| Traceability | `python -m scripts.trace_matrix` | `57 requirements, 50 with automated tests, 7 proven another way`, `missing tests: none` |
| Secret scan & UI checks | `python -m scripts.secret_scan` & `python -m scripts.ui_check` | `No secrets found.`, `UI checks passed.` |
