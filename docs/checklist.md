# Production readiness checklist

Mark each line pass, gap or not verified, with proof.

| Area | Question | Status | Proof to show |
| --- | --- | --- | --- |
| Security | Are access checks on the server and tested? | pass | `python -m pytest` (`136` tests, including `tests/test_security.py`, `tests/test_api.py`, `tests/test_rag.py`, `tests/test_mcp.py`); `app/repo.py`, `app/security.py`, `app/api/deps.py`, `app/main.py` enforce tenant/department scoping, CSRF header, and role checks on the server |
| AI safety | Do injection and misuse cases pass? | pass | `python -m scripts.evaluate` (`RELEASE GATE: PASS`, `50` cases, `hostile_blocked: 1.0`, `access_leaks: 0`); `tests/test_safety.py`; documented regex limits in `docs/day12-guardrails-and-privacy.md` and `docs/threat-model.md` |
| Privacy | Can a user export and erase data? | pass (gap: automated daily purge schedule) | `python -m scripts.lab check 19` (`tests/test_privacy.py`: `4 passed`); `GET /api/me/data`, `DELETE /api/me/data`, `app/retention.py`, and `web/src/pages/MyDataPage.tsx` verified; `python -m scripts.purge` requires a daily cron/scheduler on the host |
| Scale | Load test against the target? | pass (single-host 300-req benchmark; prod target & `pgvector` trigger noted) | `scripts/load_test.py` (`OFFLINE_DELAY_MS=800`, 300 reqs): `c=10` `p95 965 ms` (`PASS`), `c=40` `p95 1258 ms` (`PASS`), `c=100` unique `p95 2557 ms` at `40.1 req/s` (`PASS`); warm-cache `c=100` `p95 2516 ms` (`PASS`, cold-cache stampede `3035 ms`). `scripts/bench_retrieval.py`: `103.1 ms` at `1,000` chunks (`NFR-PERF-04` triggers `pgvector` before `5,000` chunks); see `docs/day20-scalability-and-performance.md` |
| Reliability | What happens when the model is down? | pass (live provider outage drill not verified) | `tests/test_providers.py` and `tests/test_rag.py` verify 20s timeout, single retry, 3-failure circuit breaker (`app/resilience.py`), and degraded extractive fallback (`NFR-REL-02..04`); `docs/runbook.md` documents `R4`/`R7` |
| Recovery | When was a restore last timed? | pass | `python -m scripts.backup` run today (`var/backups/policydesk-*.db`): `integrity_ok: True`, `audit_chain_intact: True`, completed in `0.015` s (`NFR-REL-06`); hourly off-host scheduling still needed for production |
| Observability | Can one request be traced by id? | pass | `Gateway` in `app/main.py` sets `X-Request-ID` and `request_id_var` in JSON logs (`app/observability.py`); `/healthz`, `/readyz`, and bearer-protected `/metrics` verified in `tests/test_ops.py` |
| AI quality | Did the golden set pass today? | pass | `python -m scripts.evaluate` (`reports/eval.json`): `50` cases, `status_accuracy: 1.0`, `citation_accuracy: 1.0`, `fact_accuracy: 1.0`, `p95_ms: 18.6` (offline provider; re-run when enabling a real LLM) |
| Cost | Budget, alert and price model? | pass | `python -m scripts.pricing` verified unit economics (`$0.2451`–`$0.4150`/user/month at `10,000` users, `70%` margin); monthly token budget (`app/cost.py`) and Prometheus alerts (`deploy/alerts.yml`) tested |
| Delivery | Pipeline green and rollback rehearsed? | gap (local checks pass; remote CI & rollback drill not verified) | `.github/workflows/ci.yml` defines lint, format, mypy, pytest, evaluate, trace_matrix, secret_scan, ui_check, pip-audit, web build, and Docker build; local checks and `web` build passed today, while `pip-audit`, Docker build, remote CI, and live rollback drill (`NFR-DEP-02`) were not run here |
| Ownership | Runbook, contacts and known risks? | gap | `docs/runbook.md`, `docs/threat-model.md`, `docs/POLICYDESK_OPERATING_GUIDELINES.md`, and `README.md` document risks and procedures, but real named on-call contacts and legal sign-off remain to be assigned |

## Launch hygiene: legal and trust
Not legal advice. A qualified person must check what applies to your product and country.

| Item | Status | PolicyDesk status |
| --- | --- | --- |
| Privacy policy | gap (drafted) | Draft filled with example demonstration details in `docs/privacy-policy-template.md`; needs legal/DPO review, real legal entity/hosting region, and an in-app footer/link before launch |
| Terms of service | gap (drafted) | Draft filled with example demonstration details in `docs/terms-template.md`; needs legal review and an in-app link before launch |
| Refund policy | pass (N/A for internal staff tool; gap if sold) | Internal workplace tool is provided free to staff; commercial Pilot/Business/Enterprise plans require contract/refund terms before taking payment |
| Cookie policy | pass (disclosed in UI & draft notice) | Uses one strictly necessary `HttpOnly` `SameSite=Strict` sign-in cookie (30-min expiry); disclosed on `web/src/pages/LoginPage.tsx`, `web/src/pages/MyDataPage.tsx`, and `docs/privacy-policy-template.md` |
| Cookie consent banner | pass (not required now; gap if analytics added) | Zero analytics, advertising, or non-essential cookies are set; add an explicit consent banner before introducing any non-essential cookie |
| Consent on forms | gap | `LoginPage.tsx` notes session expiry/lockout/cookie use and `HelpdeskPage.tsx` requires approval before ticket creation, but ask/ticket forms lack an inline data-handling/purpose notice linked to the privacy policy |
| Collect only needed data | pass | Collects only `email`, `role`, `departments`, PII-masked questions (`app/privacy.py`), feedback, tickets, and minimal actor/action audit events (`app/retention.py`) |
| Review third-party code and services | gap | Dependencies are pinned in `requirements.txt` and `web/package.json` with Dependabot configured (`.github/dependabot.yml`) and LLM calls isolated in `app/providers.py`, but `pip-audit`/`npm audit` and vendor DPAs were not verified here |
| No dark patterns | pass | `web/src/pages/MyDataPage.tsx` exposes clear one-click **Download my data** and **Erase my data** actions (with confirmation prompt on destructive erasure) and no deceptive nudges |
| No hidden fees | pass (N/A for internal staff tool; gap if sold) | Free internal employee portal; commercial pricing model is documented openly in `docs/PRD.md` and `scripts/pricing.py` |
| No fake reviews | pass | Zero testimonials or fabricated user reviews exist in `web/src/` or `docs/` |
| No unsupported claims | pass | `LoginPage.tsx`, `Layout.tsx`, and `docs/terms-template.md` state demonstration/assistant limits and that official source policies govern |
| Alt text | pass | `python -m scripts.ui_check` checks every `<img>` has `alt=` (the UI uses `aria-hidden` inline SVGs and labelled controls) |
| Colour contrast | pass | `python -m scripts.ui_check` passed (`UI checks passed.`, verifying WCAG `>= 4.5:1` contrast across all theme colour pairs in `web/src/styles.css`) |
| Keyboard use | not verified | `scripts/ui_check.py` verifies `:focus-visible` and `<label htmlFor=...>` associations and `tests/test_web.py` checks static assets, but `scripts/browser_check.py` was not run in a live browser today |
| Business details | gap | Footer in `web/src/components/Layout.tsx` and `web/src/pages/LoginPage.tsx` shows demonstration notice only; add real legal name, address, and contact before launch |
| Children's data | pass (internal staff scope; gap if opened publicly) | Enterprise staff portal (`docs/MRD.md`, `docs/PRD.md`); obtain legal advice and age controls before any use accessible to children |
| Unsubscribe link | pass (N/A — no marketing emails) | PolicyDesk sends no marketing or promotional emails; add an unsubscribe mechanism before sending marketing email |
| Licensed images and fonts | pass | Uses repository-owned `web/public/favicon.svg`, inline SVG icons in `web/src/components/Common.tsx`, and system/fallback sans-serif font stack in `web/src/styles.css` |
| Data deletion | pass | Self-service deletion built in `web/src/pages/MyDataPage.tsx` (`DELETE /api/me/data`), verified by `tests/test_privacy.py` (`4 passed`), plus `python -m scripts.purge` for 90-day text expiry |

## Page quality (signs of an unfinished site)
| Sign | Status | Rule & evidence |
| --- | --- | --- |
| Default tab title, default icon, placeholder text, invented testimonials | pass | Never release with these — `web/index.html` sets custom title and `favicon.svg`; `python -m scripts.ui_check` passed |
| Purple gradients, sparkle icons, glowing shapes, glass or bento cards, dot grids | pass | Use only for a reason you can state — `web/src/styles.css` uses an editorial slate/teal palette without decorative AI clichés |
| Same icon set, font and three-card layout as every template | pass | Choose to fit the user's task — custom SVG icons, role-scoped workspace sidebar, and task-specific portal views |
| Emoji in headings, dashes everywhere, hover effects on everything, three price tiers by habit | pass | Remove what does not help — `python -m scripts.ui_check` confirms zero emojis in headings; clean enterprise layout |
