import { useCallback, useEffect, useMemo, useState } from "react";
import { DocumentMeta, api } from "../api";
import {
  Badge,
  EmptyState,
  PageHeader,
  Problem,
  formatDepartment,
} from "../components/Common";
import { useAction } from "../hooks/useAction";

const PAGE_SIZE = 10;

export function PolicyLibraryPage({
  initialSearch = "",
  onAskAboutPolicy,
}: {
  initialSearch?: string;
  onAskAboutPolicy: (question: string) => void;
}) {
  const [docs, setDocs] = useState<DocumentMeta[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [department, setDepartment] = useState("all");
  const [sortBy, setSortBy] = useState<"title-asc" | "title-desc" | "version-desc">("title-asc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DocumentMeta | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch]);

  const load = useCallback(
    () =>
      run(async () => {
        setDocs((await api.documents()).documents);
      }),
    [run],
  );

  useEffect(() => {
    load();
  }, [load]);

  const departments = useMemo(
    () => Array.from(new Set(docs.map((d) => d.department))).sort(),
    [docs],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = docs.filter((d) => {
      if (department !== "all" && d.department !== department) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "title-desc") return b.title.localeCompare(a.title);
      if (sortBy === "version-desc") return b.version - a.version || a.title.localeCompare(b.title);
      return a.title.localeCompare(b.title);
    });
  }, [docs, search, department, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <>
      <PageHeader
        title="Policy Library"
        subtitle="Browse corporate and department policies authorised for your role. Access filtering is enforced on the server."
        actions={
          <button type="button" className="quiet" onClick={load} disabled={busy}>
            Refresh
          </button>
        }
      />

      <Problem text={error} />

      <section>
        <div className="grid-3">
          <div>
            <label htmlFor="library-search">Search catalogue</label>
            <input
              id="library-search"
              type="search"
              placeholder="Title, ID, or department..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <label htmlFor="library-department">Department scope</label>
            <select
              id="library-department"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All readable departments ({docs.length})</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {formatDepartment(dept)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="library-sort">Sort by</label>
            <select
              id="library-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="title-asc">Title (A–Z)</option>
              <option value="title-desc">Title (Z–A)</option>
              <option value="version-desc">Highest Version</option>
            </select>
          </div>
        </div>

        <p className="note" style={{ marginBottom: 0 }}>
          Showing {pageItems.length} of {filtered.length} matching policy documents. Metadata such
          as policy owner, effective date, and formal review status are not stored in version 1.
        </p>
      </section>

      {selected && (
        <section>
          <div className="row-between" style={{ marginBottom: "0.5rem" }}>
            <h3>Policy Record: {selected.title}</h3>
            <button type="button" className="quiet sm" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <div className="grid-3" style={{ marginBottom: "0.75rem" }}>
            <div>
              <div className="note">Document ID</div>
              <div className="mono">{selected.id}</div>
            </div>
            <div>
              <div className="note">Department Scope</div>
              <div>
                <Badge tone={selected.department === "general" ? "brand" : "teal"}>
                  {formatDepartment(selected.department)}
                </Badge>
              </div>
            </div>
            <div>
              <div className="note">Stored Revision</div>
              <div>Version {selected.version}</div>
            </div>
          </div>
          <div className="banner info" style={{ marginBottom: "0.75rem" }}>
            <strong>Full document reader pending backend API:</strong> Currently{" "}
            <span className="mono">GET /api/documents</span> exposes document metadata only. Use{" "}
            <strong>Ask PolicyDesk</strong> to query sections and receive cited excerpts from this
            policy.
          </div>
          <div className="row">
            <button
              type="button"
              onClick={() => onAskAboutPolicy(`Summarise the key rules in ${selected.title}.`)}
            >
              Ask PolicyDesk about this policy
            </button>
            <button type="button" className="quiet" onClick={() => window.print()}>
              Print summary
            </button>
          </div>
        </section>
      )}

      <section>
        {pageItems.length === 0 ? (
          <EmptyState
            title="No matching policies"
            detail="Adjust your search term or department filter to view available policies."
            action={
              (search || department !== "all") && (
                <button
                  type="button"
                  className="quiet sm"
                  onClick={() => {
                    setSearch("");
                    setDepartment("all");
                    setPage(1);
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Document ID</th>
                    <th>Policy Title</th>
                    <th>Department</th>
                    <th>Version</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((doc) => (
                    <tr key={doc.id}>
                      <td className="mono">{doc.id}</td>
                      <td>
                        <strong>{doc.title}</strong>
                      </td>
                      <td>
                        <Badge tone={doc.department === "general" ? "brand" : "teal"}>
                          {formatDepartment(doc.department)}
                        </Badge>
                      </td>
                      <td>v{doc.version}</td>
                      <td>
                        <div className="row">
                          <button
                            type="button"
                            className="quiet sm"
                            onClick={() => setSelected(doc)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="sm"
                            onClick={() =>
                              onAskAboutPolicy(`What are the rules in ${doc.title}?`)
                            }
                          >
                            Ask
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="row-between" style={{ marginTop: "0.9rem" }}>
                <span className="note">
                  Page {safePage} of {totalPages}
                </span>
                <div className="row">
                  <button
                    type="button"
                    className="quiet sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="quiet sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
