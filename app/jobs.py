"""A job queue in the database: slow work happens after the request has returned."""

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass

from app.db import Database

STALE_SECONDS = 300


@dataclass(frozen=True)
class Job:
    """One claimed background job."""

    id: int
    tenant_id: str
    kind: str
    payload: dict
    attempts: int


class JobQueue:
    """SQLite-backed deduplicated job queue with retries, backoff, and stale recovery."""

    def __init__(self, db: Database, clock: Callable[[], float]):
        self.db, self.clock = db, clock

    def enqueue(self, tenant_id: str, kind: str, payload: dict) -> tuple[int, bool]:
        """Return (job_id, is_new). Identical queued/running work is deduplicated."""
        text = json.dumps(payload, sort_keys=True)
        key = hashlib.sha256(f"{kind}:{text}".encode()).hexdigest()
        with self.db.session(write=True) as conn:
            inserted = conn.execute(
                "INSERT INTO jobs (tenant_id, kind, payload, dedupe_key) VALUES (?, ?, ?, ?) "
                "ON CONFLICT (tenant_id, dedupe_key) DO NOTHING",
                (tenant_id, kind, text, key),
            ).rowcount
            # Allow completed or dead work with identical payload to be queued again.
            conn.execute(
                "UPDATE jobs SET status = 'queued', attempts = 0, run_after = 0, "
                "last_error = '' "
                "WHERE tenant_id = ? AND dedupe_key = ? AND status IN ('done', 'dead')",
                (tenant_id, key),
            )
            row = conn.execute(
                "SELECT id FROM jobs WHERE tenant_id = ? AND dedupe_key = ?",
                (tenant_id, key),
            ).fetchone()
        if row is None:
            raise RuntimeError("Job could not be loaded after enqueue.")
        return int(row["id"]), bool(inserted)

    def claim(self) -> Job | None:
        """Atomically claim one ready job under an immediate write transaction."""
        now = self.clock()
        with self.db.session(write=True) as conn:
            # Reclaim stale running jobs from crashed workers, or retire exhausted ones.
            conn.execute(
                "UPDATE jobs SET status = CASE WHEN attempts >= max_attempts THEN 'dead' "
                "ELSE 'queued' END WHERE status = 'running' AND locked_at < ?",
                (now - STALE_SECONDS,),
            )
            row = conn.execute(
                "SELECT * FROM jobs WHERE status = 'queued' AND run_after <= ? "
                "ORDER BY id LIMIT 1",
                (now,),
            ).fetchone()
            if row is None:
                return None
            conn.execute(
                "UPDATE jobs SET status = 'running', attempts = attempts + 1, locked_at = ? "
                "WHERE id = ?",
                (now, row["id"]),
            )
        return Job(
            int(row["id"]),
            str(row["tenant_id"]),
            str(row["kind"]),
            json.loads(row["payload"]),
            int(row["attempts"]) + 1,
        )

    def complete(self, job_id: int) -> None:
        """Mark a finished job as done."""
        with self.db.session(write=True) as conn:
            conn.execute(
                "UPDATE jobs SET status = 'done', last_error = '' WHERE id = ?",
                (job_id,),
            )

    def fail(self, job_id: int, error: str) -> str:
        """Schedule exponential retry backoff, or mark dead after max_attempts."""
        with self.db.session(write=True) as conn:
            row = conn.execute(
                "SELECT attempts, max_attempts FROM jobs WHERE id = ?", (job_id,)
            ).fetchone()
            if row is None:
                raise ValueError(f"unknown job id: {job_id}")
            status = "dead" if row["attempts"] >= row["max_attempts"] else "queued"
            delay = 5 * 2 ** int(row["attempts"])
            conn.execute(
                "UPDATE jobs SET status = ?, run_after = ?, last_error = ? WHERE id = ?",
                (status, self.clock() + delay, error[:200], job_id),
            )
        return status
