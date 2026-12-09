# Day 6 — SOLID Principles, Ports & Adapters, and Configuration Management

This document records the Day 6 engineering work on [`app/ports.py`](../app/ports.py) and [`app/config.py`](../app/config.py), explaining how SOLID principles, hexagonal ports, and fail-fast immutable configuration work in PolicyDesk.

---

## 1. The Five SOLID Principles in PolicyDesk

| Principle | Meaning | PolicyDesk Locations |
| --- | --- | --- |
| **S — Single Responsibility Principle** | Each module has one primary reason to change. | [`app/privacy.py`](../app/privacy.py) handles only PII masking (`mask_pii`); [`app/cost.py`](../app/cost.py) handles only token cost and monthly usage calculation (`cost_usd`, `tokens_this_month`); [`app/config.py`](../app/config.py) handles only settings loading and startup validation; [`app/security.py`](../app/security.py) handles password hashing, sign-in lockouts, JWT sessions, and role checks. |
| **O — Open/Closed Principle** | Support new implementations without changing core business pipelines. | [`app/providers.py`](../app/providers.py) lets new LLM or embedding vendors be added as new adapter classes (`GeminiModel`, `OpenAICompatibleModel`, `OfflineModel`, `ResilientModel`) wired in `build_model` / `build_embedder`, without modifying [`app/rag.py`](../app/rag.py). |
| **L — Liskov Substitution Principle** | Any implementation of an abstraction can replace another without breaking callers. | `OfflineModel`, `GeminiModel`, `OpenAICompatibleModel`, `ResilientModel` (and test doubles such as `Scripted` in `tests/test_rag.py`) all implement `ChatModel` and return `Completion`, so `RagService` operates identically across offline tests and live providers. |
| **I — Interface Segregation Principle** | Keep interfaces small and focused so callers only depend on methods they actually need. | [`app/ports.py`](../app/ports.py) defines two minimal interfaces: `ChatModel` (`name` + `complete(system, user)`) and `Embedder` (`name`, `min_similarity` + `embed(texts, kind)`), rather than one bloated AI-client interface. |
| **D — Dependency Inversion Principle** | High-level domain/service modules depend on abstractions, not concrete vendor SDKs or HTTP clients. | [`app/domain.py`](../app/domain.py) and [`app/ports.py`](../app/ports.py) import zero web, database, or HTTP libraries. [`app/rag.py`](../app/rag.py) (`RagService`) receives `ChatModel` and `Embedder` abstractions via constructor injection from the composition root [`app/services.py`](../app/services.py) (`build_services`). |

---

## 2. Purpose of Ports and Adapters

- **Ports** ([`app/ports.py`](../app/ports.py)) live at the application boundary and express what business logic needs (`ChatModel`, `Embedder`) in domain types (`Completion`).
- **Adapters** ([`app/providers.py`](../app/providers.py), [`app/embeddings.py`](../app/embeddings.py)) translate those port calls into concrete external protocols (Gemini Interactions API, OpenAI-compatible chat completions, `HashingEmbedder`, or `OfflineModel`) and isolate retries/circuit breakers (`ResilientModel`).
- This keeps external vendor URLs, JSON payloads, and HTTP libraries out of `app/rag.py` and `app/domain.py`, making unit testing fast, deterministic, and offline-capable without monkeypatching HTTP internals everywhere.

---

## 3. Why `typing.Protocol` Is Used

PolicyDesk uses `typing.Protocol` (structural subtyping) rather than `abc.ABC` inheritance because:

1. **Zero coupling to a base class:** Adapters (`GeminiModel`, `OpenAICompatibleModel`, `OfflineModel`, `ResilientModel`) and test fakes (`Scripted` in `tests/test_rag.py`) satisfy `ChatModel` automatically simply by defining `name: str` and `complete(self, system: str, user: str) -> Completion`.
2. **Static type checking with `mypy`:** Missing methods, wrong signatures, or missing attributes on any provider or decorator are caught statically at check time.
3. **Clean composition/decoration:** Wrappers like `ResilientModel` take `inner: ChatModel` and implement `ChatModel` themselves without inheritance hierarchies.

---

## 4. How `ChatModel` Supports Interchangeable Providers

`ChatModel` declares only `name: str` and `complete(system: str, user: str) -> Completion`. Because `RagService` depends strictly on `ChatModel`:

- In tests and local development (`LLM_PROVIDER=offline`), `build_model` supplies `OfflineModel` (zero API keys, zero network calls).
- In Gemini deployments (`LLM_PROVIDER=gemini`), `build_model` supplies `ResilientModel(GeminiModel(...))`.
- With OpenAI-compatible endpoints (`LLM_PROVIDER=openai`), `build_model` supplies `ResilientModel(OpenAICompatibleModel(...))`.
- Switching providers is purely configuration (`NFR-MNT-01`), proved in `tests/test_providers.py` and `tests/test_rag.py`.

---

## 5. Why Immutable `Settings` Are Useful

`Settings` in [`app/config.py`](../app/config.py) uses `@dataclass(frozen=True)`:

- **Prevents accidental runtime mutation:** Request handlers, middleware, and services cannot silently change `secret_key`, `monthly_token_budget`, `session_minutes`, or `llm_provider` mid-process.
- **Safe sharing across concurrent threads/requests:** An immutable object can be shared safely on `app.state.services.settings`.
- **Deterministic test overrides:** Tests clone and vary a single setting cleanly with `dataclasses.replace(settings, ...)` (e.g., `test_rate_limit` in `tests/test_api.py`) without mutating global state.

---

## 6. How Environment-Based Configuration Works

Following 12-Factor Factor III, `load_settings(env: Mapping[str, str] | None = None) -> Settings`:

1. Reads from `os.environ` in production/CLI runs, or from an explicit `Mapping[str, str]` passed by unit tests (`tests/test_domain.py`) for deterministic isolation.
2. Parses typed integers (`MONTHLY_TOKEN_BUDGET`, `RATE_LIMIT_PER_MINUTE`, `LOGIN_LIMIT_PER_MINUTE`, `SESSION_MINUTES`, `MAX_QUESTION_CHARS`, `MAX_BODY_BYTES`, `CACHE_TTL_SECONDS`, `OFFLINE_DELAY_MS`) and floats (`PRICE_INPUT_PER_MILLION`, `PRICE_OUTPUT_PER_MILLION`), failing fast with `RuntimeError` if a numeric setting is malformed.
3. Supports offline local development out of the box when no external API keys are configured, generating an ephemeral random signing key (`secrets.token_urlsafe(48)`) in non-production when `SECRET_KEY` is omitted.

---

## 7. Why Production Rejects Weak Secrets

In [`app/config.py`](../app/config.py), when `APP_ENV == "prod"` (`Settings.is_prod`), `load_settings` rejects any `SECRET_KEY` that is empty, shorter than 32 characters, or equal to `DEV_ONLY_SECRET` (`NFR-SEC-01`):

- `SECRET_KEY` signs HS256 JWT session cookies ([`app/security.py`](../app/security.py)). A known placeholder (`DEV_ONLY_SECRET`), blank secret, or short secret allows attackers to forge valid authentication tokens for any user or administrator.
- Generating a random fallback secret in production would silently invalidate all user sessions on every restart or across multiple workers, whereas failing at startup prevents an insecure deployment from ever accepting traffic (`NFR-MNT-02`).
- Error messages never echo the secret value itself.

---

## 8. Why a Real Provider Must Reject a Missing API Key

When `LLM_PROVIDER != "offline"`, `load_settings` immediately raises `RuntimeError("LLM_API_KEY is needed when LLM_PROVIDER is not 'offline'")` (and requires `LLM_API_URL` when `LLM_PROVIDER == "openai"`), enforcing `NFR-MNT-02`:

- Failing at startup prevents the service from starting in a half-broken state that passes `/healthz` only to fail with `502` / `ProviderError` on the first real employee question.
- Keeping `LLM_PROVIDER=offline` exempt preserves fast, credential-free local development and CI testing.

---

## 9. What the Break-It Test Demonstrated

During Day 6 verification:

1. The production secret guard in [`app/config.py`](../app/config.py) was temporarily replaced with `if False:`.
2. Running `python -m pytest tests/test_domain.py` immediately caught the regression: **`1 failed, 3 passed`**, with `test_production_refuses_a_weak_secret` (`@pytest.mark.req("NFR-SEC-01")`) failing because `load_settings({"APP_ENV": "prod", "SECRET_KEY": secret})` failed to raise `RuntimeError` for `""`, `"short"`, and `DEV_ONLY_SECRET`.
3. Restoring `if app_env == "prod" and (len(secret) < 32 or secret == DEV_ONLY_SECRET):` returned `tests/test_domain.py` and `python -m scripts.lab check 6` to **`4 passed`**.

This proves `NFR-SEC-01` is actively enforced by automated tests rather than relying on manual code inspection.
