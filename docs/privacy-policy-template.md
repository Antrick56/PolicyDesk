# Privacy notice (DRAFT — example details; not legal advice)

> **Status:** Draft example completed for PolicyDesk demonstration. Review and approve with qualified legal/privacy counsel before public or production use.

**Who we are:** Acme Technologies Pvt. Ltd. (fictional demonstration organisation), 100 Residency Road, Bengaluru 560025, India. Privacy & Grievance contact: `privacy@acme.example`.

| What we collect | Why | Kept for |
| --- | --- | --- |
| Work email, role, department | Sign-in and access control (`FR-01`, `FR-02`) | While the account exists |
| Questions (personal details masked) | Answer policy questions and improve retrieval quality (`FR-03`, `NFR-PRV-01`) | Up to 90 days (`python -m scripts.purge`), or text replaced with `[erased]` immediately on request |
| Helpdesk tickets (title, body, category, status) | Route and resolve support requests (`FR-05`, `FR-06`) | While open plus 180 days, or text replaced with `[erased]` immediately on request |
| Question feedback ratings | Measure answer usefulness (`FR-08`) | Until account deletion or user erasure (`DELETE /api/me/data`) |
| Usage token counts (without question text or user ID after erasure) | Enforce monthly organisation token budgets (`NFR-COST-01`) | Retained as non-identifying monthly accounting totals |
| Audit events (actor ID, action, timestamp, hash chain) | Tamper-evident security accountability (`FR-10`) | 365 days (never stores erased question or ticket text) |

- **Shared with:** External AI model/embedding providers only when `LLM_PROVIDER` or `EMBEDDING_PROVIDER` is configured beyond `offline` (e.g., Google Gemini API in US/global Google Cloud regions with `store: false`, or an organisation-approved OpenAI-compatible endpoint) and the organisation's application hosting provider (example region: India / `ap-south-1`). Only masked questions and authorised document excerpts are sent to external model providers.
- **Cookie:** One strictly necessary `HttpOnly` sign-in session cookie (30-minute expiry); zero analytics, advertising, or cross-site tracking cookies.
- **Your choices:** Inspect, download (JSON export), or permanently erase your stored question text, feedback, and ticket text at any time on the **My data** page (`GET` / `DELETE /api/me/data`). You may also raise a privacy question or complaint with the Privacy / Grievance Officer at `privacy@acme.example` (and, where applicable under India's Digital Personal Data Protection framework, escalate unresolved complaints to the Data Protection Board).
