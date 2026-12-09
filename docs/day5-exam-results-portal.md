# Day 5 — Exam Results Portal Architecture Drill

> **Scope:** Standalone architecture design exercise (not part of PolicyDesk and not implemented in this repository).

---

## 1. Scenario Overview

An examination results portal serves relatively quiet traffic most of the year, then experiences an **extremely high read-traffic spike for one hour** when examination results are published and thousands of students check their scores simultaneously.

---

## 2. Context Diagram

```mermaid
flowchart LR
  Student["Student\n(Checks personal exam results)"]
  Admin["Exam Board / Registrar Staff\n(Publishes & verifies official results)"]

  subgraph SystemBoundary["Exam Results Portal"]
    Portal["Exam Results Portal\n(Authentication, Result Lookup, Status)"]
  end

  IdP["University / National Identity Provider\n(SSO / Student Credentials)"]
  SIS["Student Information / Grading System\n(Authoritative Exam Scores)"]
  EmailSMS["Notification Service\n(Optional Email/SMS Alerts)"]

  Student -->|"HTTPS: Sign in & view results"| Portal
  Admin -->|"HTTPS: Upload / freeze & publish result batch"| Portal
  Portal -->|"OIDC / SAML: Verify student identity"| IdP
  SIS -->|"Signed batch export prior to release"| Portal
  Portal -->|"Publish-ready notification"| EmailSMS
```

### Main Users and External Systems
- **Students:** Read-heavy consumers checking their own individual results during the 1-hour publication window.
- **Exam Board / Registrar Staff:** Low-volume administrative users who ingest, verify, and flip the release flag on pre-computed results before publication.
- **Identity Provider (IdP):** External authentication system verifying student identity (or issuing short-lived session tokens).
- **Student Information / Grading System (SIS):** Upstream authoritative source of finalized grades, batch-exported before the portal opens so live grading tables are never hammered by student reads.
- **Notification Service:** Optional outbound alert trigger (must avoid sending everyone a "results live" blast at the exact same second unless staggered).

---

## 3. Container Diagram

```mermaid
flowchart LR
  Student["Student Browser"]
  Admin["Registrar Browser"]

  subgraph Edge["Edge & Ingress Boundary"]
    CDN["CDN / Edge Cache\n(Static Portal UI + Assets)"]
    LB["Load Balancer + WAF\n(TLS, Rate Limit, Waiting Room)"]
  end

  subgraph Compute["Auto-Scaled Application Tier"]
    Web["Stateless Portal API Cluster\n(JWT Session Check, Student Result Lookup)"]
    Prep["Pre-Publish Batch Worker\n(Imports & Validates Signed Grades)"]
  end

  subgraph DataTier["Read-Optimized Data Tier"]
    Redis[("Distributed Cache (Redis)\n(Keyed by student_id + exam_cycle)")]
    PrimaryDB[("Primary Relational DB\n(Write/Admin + Release Flag)")]
    Replicas[("Read Replicas (DB)\n(Read-Only Student Queries)")]
  end

  subgraph External["External Systems"]
    IdP["Identity Provider (OIDC)"]
    SIS["Upstream Grading System (SIS)"]
  end

  Student -->|"HTTPS: Static UI"| CDN
  Student -->|"HTTPS: GET /api/results"| LB
  Admin -->|"HTTPS: Publish & Monitor"| LB
  LB --> Web
  Web -->|"Verify token / OIDC"| IdP
  Web -->|"1. Cache lookup"| Redis
  Web -->|"2. Cache miss -> Read-only query"| Replicas
  PrimaryDB -->|"Async Replication"| Replicas
  SIS -->|"Pre-release signed batch"| Prep
  Prep -->|"Bulk load prior to T=0"| PrimaryDB
  Prep -->|"Optional pre-warm"| Redis
```

---

## 4. Request Flow (Student Request to Displayed Results)

1. **Static shell from CDN:** Student opens the portal URL; HTML/JS/CSS load entirely from the CDN edge with zero origin server hits.
2. **Authentication:** Student authenticates via the Identity Provider (or pre-authenticated portal session) and receives a signed, short-lived `HttpOnly` cookie/JWT containing their `student_id`.
3. **Edge protection & routing:** Student's browser requests `GET /api/results` through the WAF/Load Balancer (which enforces per-user rate limits so automated refresh scripts do not flood the origin, and can activate a lightweight queue/waiting room if concurrency exceeds capacity).
4. **Stateless API authorization:** An auto-scaled Portal API instance validates the JWT signature and reads `student_id` strictly from the verified token (never from a query parameter, preventing IDOR leaks of other students' grades).
5. **Fast read path (Cache -> Read Replica):**
   - API checks `Redis` for `results:{exam_cycle}:{student_id}`.
   - If cached (pre-warmed or previously fetched), it returns the immutable JSON payload in single-digit milliseconds without touching the database.
   - On cache miss, API queries a **DB Read Replica** with `WHERE student_id = ?`, populates Redis with a TTL covering the release window, and returns the result.
6. **Display:** The browser renders the student's grades cleanly and disables rapid auto-polling.

---

## 5. Two Architectural Options & Trade-Offs

### Option 1 — Pre-Warmed Distributed Cache + Read Replicas + Load-Balanced Stateless API
- **Design:** Grades are bulk-loaded into the Primary DB before the release hour, pre-warmed into a Redis cluster (or populated on first read with read replicas behind it), and served by pre-warmed stateless API instances behind a load balancer and CDN.
- **Key Trade-Off:** **Cost and cache-consistency management vs. predictable sub-second latency.** Pre-warming Redis and scaling API/read-replica capacity ahead of the 1-hour spike virtually eliminates DB bottlenecks, but requires provisioning extra cache/compute capacity for the peak window and carefully ensuring any last-minute grade correction invalidates the affected student's Redis key immediately.

### Option 2 — Pre-Generated Per-Student Signed Static Documents in Edge Object Storage + CDN
- **Design:** Prior to publication, a batch job generates an immutable, access-controlled JSON/HTML result payload per student in object storage (e.g., S3/GCS); after authenticating at the portal API, the student receives a short-lived signed URL (or edge-verified token) to fetch their static result file directly from the CDN/object store.
- **Key Trade-Off:** **Near-infinite read scalability vs. rigid update/access-revocation flow.** Offloading result reads to object storage + CDN absorbs massive spikes with minimal origin compute, but any grade correction or emergency takedown requires regenerating objects and purging CDN caches, and signed URLs must be tightly time-bounded and non-enumerable (`UUID`/HMAC-signed) to prevent unauthorized sharing or guessing.

---

## 6. Handling the Sudden One-Hour Read-Traffic Spike

The portal survives the 1-hour flash crowd by combining four mechanisms—each built on explicit assumptions:

1. **Decouple writes from reads (Pre-computation):** All grade imports, calculations, and PDF/JSON formatting finish *before* publication (`T - 1h`). During the spike hour, the system is 100% read-only (no heavy joins or live SIS calls).
   - *Assumption:* Upstream grading is finalized before the portal opens; last-minute edits during the hour are rare.
2. **CDN offload for static assets:** Serving the UI shell, fonts, and scripts from a CDN removes 80%+ of HTTP requests before they ever reach the origin load balancer.
   - *Assumption:* Static UI assets are cacheable and contain zero student-specific data.
3. **In-memory / Distributed Cache (`Redis`) + Read Replicas:** Because each student's result is small (~1–5 KB) and immutable during the release hour, even 100,000 students' results fit in <1 GB of Redis RAM. Cache hits avoid the relational database completely; read replicas absorb cache misses and protect the primary DB.
   - *Assumption:* Dataset size fits comfortably in cache memory and stale-read lag on async replicas is acceptable once data is frozen before release.
4. **Pre-warmed Horizontal Scaling + Graceful Shedding:** Stateless API instances are **pre-scaled** 15–30 minutes *before* results drop (reactive CPU auto-scaling is too slow for a 60-second vertical spike), paired with per-user rate limiting and a virtual waiting room/retry-after header (`429`/`503` with jittered backoff) if concurrency hits the tested ceiling.
   - *Assumption:* Publication time is known in advance so scheduled pre-scaling and load testing can verify capacity before launch day.
