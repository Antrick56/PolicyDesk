"""The background worker. Run as a second process: python -m app.worker"""

import logging
import time

from dotenv import load_dotenv

from app.config import load_settings
from app.ingest import ingest_document
from app.jobs import Job, JobQueue
from app.observability import setup_logging
from app.services import Services, build_services

log = logging.getLogger("policydesk.worker")


def handle(services: Services, job: Job) -> None:
    """Dispatch a single background job by kind."""
    if job.kind != "ingest":
        raise ValueError(f"unknown job kind: {job.kind}")
    ingest_document(
        services.db,
        services.embedder,
        job.tenant_id,
        "worker",
        job.payload["id"],
        job.payload["title"],
        job.payload["department"],
        job.payload["body"],
        services.clock(),
    )


def run_once(services: Services, queue: JobQueue) -> bool:
    """Claim and run at most one job; return True if a job was processed."""
    job = queue.claim()
    if job is None:
        return False
    try:
        handle(services, job)
    except Exception as error:  # keep the worker alive across individual bad jobs
        status = queue.fail(job.id, type(error).__name__)
        log.warning("job failed", extra={"fields": {"job": job.id, "status": status}})
    else:
        queue.complete(job.id)
        log.info("job done", extra={"fields": {"job": job.id}})
    return True


def main() -> None:
    """Poll the queue until interrupted."""
    load_dotenv()
    setup_logging()
    services = build_services(load_settings())
    queue = JobQueue(services.db, services.clock)
    try:
        while True:
            if not run_once(services, queue):
                time.sleep(2)
    except KeyboardInterrupt:
        log.info("worker stopped")


if __name__ == "__main__":
    main()
