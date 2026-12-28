import { FormEvent, ReactNode, useState } from "react";
import { User } from "../api";
import { Badge, NavIcon } from "./Common";

export type PageId =
  | "overview"
  | "library"
  | "ask"
  | "help"
  | "data"
  | "ack"
  | "ops"
  | "admin-policies"
  | "admin-audit"
  | "admin-roadmap";

export type NavItem = {
  id: PageId;
  label: string;
  section: "workspace" | "admin";
  icon: string;
  badge?: string;
};

export function Layout({
  user,
  activePage,
  navItems,
  onNavigate,
  onGlobalSearch,
  onSignOut,
  breadcrumbs,
  statusNotice,
  children,
}: {
  user: User;
  activePage: PageId;
  navItems: NavItem[];
  onNavigate: (page: PageId) => void;
  onGlobalSearch: (query: string) => void;
  onSignOut: () => void;
  breadcrumbs: string[];
  statusNotice?: string;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const orgName = user.email.split("@")[1]?.split(".")[0] ?? "organisation";
  const workspaceItems = navItems.filter((item) => item.section === "workspace");
  const adminItems = navItems.filter((item) => item.section === "admin");

  const selectPage = (page: PageId) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    onGlobalSearch(searchQuery.trim());
    setMobileOpen(false);
  };

  return (
    <div className="portal-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="topbar">
        <button
          type="button"
          className="icon-btn mobile-only"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          Menu
        </button>
        <button
          type="button"
          className="icon-btn desktop-only"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? ">>" : "<<"}
        </button>

        <div className="topbar-brand">
          <span className="brand-mark" aria-hidden="true">P</span>
          <h1>PolicyDesk</h1>
          <span className="topbar-org">{orgName} workspace</span>
        </div>

        <form className="topbar-search" onSubmit={submitSearch} role="search">
          <label htmlFor="global-policy-search">Search readable policies</label>
          <input
            id="global-policy-search"
            type="search"
            placeholder="Search policy catalogue..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </form>

        <div className="topbar-user">
          {statusNotice && <Badge tone="teal">{statusNotice}</Badge>}
          <div className="topbar-user-meta">
            <span className="topbar-email">{user.email}</span>
            <span className="topbar-role">
              {user.role}
              {user.departments.length > 0 ? ` · ${user.departments.join(", ")}` : ""}
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <div className="portal-body">
        <div
          className={mobileOpen ? "drawer-backdrop open" : "drawer-backdrop"}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
        <aside
          className={`sidebar${collapsed ? " collapsed" : ""}${mobileOpen ? " mobile-open" : ""}`}
          aria-label="Portal navigation"
        >
          <nav aria-label="Pages">
            <div className="nav-group-label">Workspace</div>
            <div className="nav-list">
              {workspaceItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="nav-item"
                  aria-current={activePage === item.id ? "page" : undefined}
                  onClick={() => selectPage(item.id)}
                  title={item.label}
                >
                  <span className="nav-icon">
                    <NavIcon kind={item.icon} />
                  </span>
                  <span className="nav-label">{item.label}</span>
                  {item.badge && <span className="nav-badge">{item.badge}</span>}
                </button>
              ))}
            </div>

            {adminItems.length > 0 && (
              <>
                <div className="nav-group-label" style={{ marginTop: "1.1rem" }}>
                  Administration
                </div>
                <div className="nav-list">
                  {adminItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="nav-item"
                      aria-current={activePage === item.id ? "page" : undefined}
                      onClick={() => selectPage(item.id)}
                      title={item.label}
                    >
                      <span className="nav-icon">
                        <NavIcon kind={item.icon} />
                      </span>
                      <span className="nav-label">{item.label}</span>
                      {item.badge && <span className="nav-badge">{item.badge}</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </nav>

          <div className="sidebar-footer">
            <div className="nav-label note" style={{ fontSize: "0.75rem" }}>
              Access scope:{" "}
              <strong>
                {user.role === "admin"
                  ? "Organisation-wide"
                  : ["general", ...user.departments].join(", ")}
              </strong>
            </div>
          </div>
        </aside>

        <div className="main-wrap">
          <main id="main-content" className="main-content">
            <div className="breadcrumbs" aria-label="Breadcrumb">
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb}>
                  {idx > 0 ? " / " : ""}
                  {idx === breadcrumbs.length - 1 ? <strong>{crumb}</strong> : crumb}
                </span>
              ))}
            </div>
            {children}
          </main>
          <footer className="portal-footer">
            PolicyDesk Enterprise Governance &amp; Policy Portal — Fictional company demonstration
            data. Verify critical decisions against official source policies.
          </footer>
        </div>
      </div>
    </div>
  );
}
