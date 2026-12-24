import { Badge, EmptyState, PageHeader } from "../components/Common";

export function AcknowledgementsPage() {
  return (
    <>
      <PageHeader
        title="My Compliance & Acknowledgements"
        subtitle="Track mandatory policy attestations and version confirmations."
        actions={<Badge tone="warn">Proposed Backend Feature (Phase E)</Badge>}
      />

      <EmptyState
        title="Policy acknowledgement tracking is not yet enabled"
        detail="PolicyDesk version 1 stores policy documents and versions without an employee acknowledgement table or attestation API. No synthetic acknowledgement records are shown here."
      />

      <section>
        <h3>Planned Phase E Governance Capabilities</h3>
        <ul>
          <li>Pending and completed policy acknowledgements bound to exact document versions.</li>
          <li>Immutable server-side timestamps recorded in the tamper-evident audit log.</li>
          <li>Re-acknowledgement triggers whenever a policy publishes a new version.</li>
        </ul>
      </section>
    </>
  );
}
