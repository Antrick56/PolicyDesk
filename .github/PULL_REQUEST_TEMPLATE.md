## Summary

<!-- Describe what this PR changes and why. -->

## Related Requirement / ADR

<!-- Reference the FR-XX / NFR-XXX-XX requirement(s) from docs/PRD.md or ADR from docs/adr/. -->

## Design & Security Checklist

- [ ] `app/domain.py` and `app/ports.py` remain free of web, HTTP, and database imports.
- [ ] All SQL queries use `?` parameters and filter business records by `tenant_id` (and `readable_departments()` before retrieval ranking).
- [ ] No secrets, keys, passwords, questions, or answers are printed, logged, or committed.
- [ ] State-changing user actions require explicit confirmation and write an `audit_log` entry.
- [ ] Documentation (`docs/MRD.md`, `docs/PRD.md`, `docs/architecture.md`, `docs/POLICYDESK_OPERATING_GUIDELINES.md`) remains consistent.

## Verification

Run and paste/confirm local check results:

- [ ] `ruff check . && ruff format --check . && mypy`
- [ ] `python -m pytest`
- [ ] `python -m scripts.evaluate`
- [ ] `python -m scripts.trace_matrix`
- [ ] `python -m scripts.secret_scan`
- [ ] `python -m scripts.ui_check`
- [ ] `cd web && npm run typecheck && npm run build` (if `web/` changed)
