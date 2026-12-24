import { useCallback, useEffect, useState } from "react";
import { User, api } from "./api";
import { AskHistoryEntry } from "./components/AskWorkspace";
import { Layout, NavItem, PageId } from "./components/Layout";
import { AcknowledgementsPage } from "./pages/AcknowledgementsPage";
import {
  AdminAuditPage,
  AdminGovernanceRoadmapPage,
  AdminOperationsPage,
  AdminPoliciesPage,
} from "./pages/AdminPages";
import { AskPage } from "./pages/AskPage";
import { HelpdeskPage } from "./pages/HelpdeskPage";
import { LoginPage } from "./pages/LoginPage";
import { MyDataPage } from "./pages/MyDataPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PolicyLibraryPage } from "./pages/PolicyLibraryPage";

const NAV_ITEMS: NavItem[] = [
  { id: "overview", label: "Overview", section: "workspace", icon: "overview" },
  { id: "library", label: "Policy Library", section: "workspace", icon: "library" },
  { id: "ask", label: "Ask PolicyDesk", section: "workspace", icon: "ask" },
  { id: "help", label: "Helpdesk", section: "workspace", icon: "help" },
  { id: "data", label: "My data", section: "workspace", icon: "data" },
  { id: "ack", label: "My Compliance", section: "workspace", icon: "ack", badge: "Soon" },
  { id: "ops", label: "Operations", section: "admin", icon: "ops" },
  { id: "admin-policies", label: "Policy Management", section: "admin", icon: "ingest" },
  { id: "admin-audit", label: "Audit Logs", section: "admin", icon: "audit" },
  { id: "admin-roadmap", label: "Governance Roadmap", section: "admin", icon: "ack", badge: "Plan" },
];

const BREADCRUMBS: Record<PageId, string[]> = {
  overview: ["Employee Portal", "Overview"],
  library: ["Employee Portal", "Policy Library"],
  ask: ["Employee Portal", "Ask PolicyDesk"],
  help: ["Employee Portal", "Helpdesk"],
  data: ["Employee Portal", "My Data & Privacy"],
  ack: ["Employee Portal", "My Compliance"],
  ops: ["Administration", "Operations & Health"],
  "admin-policies": ["Administration", "Policy Management & Ingestion"],
  "admin-audit": ["Administration", "Audit Logs"],
  "admin-roadmap": ["Administration", "Governance Roadmap"],
};

function pageFromHash(isAdmin: boolean): PageId {
  const raw = window.location.hash.replace(/^#/, "") as PageId;
  const match = NAV_ITEMS.find((item) => item.id === raw);
  if (!match) return "overview";
  if (match.section === "admin" && !isAdmin) return "overview";
  return match.id;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);
  const [page, setPage] = useState<PageId>("overview");
  const [librarySearch, setLibrarySearch] = useState("");
  const [askPrefill, setAskPrefill] = useState("");
  const [askHistory, setAskHistory] = useState<AskHistoryEntry[]>([]);

  useEffect(() => {
    api
      .me()
      .then((r) => {
        setUser(r.user);
        setPage(pageFromHash(r.user.role === "admin"));
      })
      .catch(() => {})
      .finally(() => setChecked(true));
  }, []);

  useEffect(() => {
    const onHash = () => {
      if (user) setPage(pageFromHash(user.role === "admin"));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [user]);

  const navigate = useCallback(
    (next: PageId) => {
      if (next !== "ask") setAskPrefill("");
      setPage(next);
      window.location.hash = next;
    },
    [],
  );

  const recordAsk = useCallback((entry: AskHistoryEntry) => {
    setAskHistory((prev) => [entry, ...prev].slice(0, 20));
  }, []);

  if (!checked) {
    return (
      <main className="main-content">
        <p>Loading PolicyDesk...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onDone={(loggedIn) => {
          setUser(loggedIn);
          setPage("overview");
          window.location.hash = "overview";
        }}
      />
    );
  }

  const signOut = async () => {
    await api.logout();
    setUser(null);
    setAskHistory([]);
    setLibrarySearch("");
    setAskPrefill("");
    setPage("overview");
    window.location.hash = "";
  };

  const visibleNav = NAV_ITEMS.filter(
    (item) => item.section !== "admin" || user.role === "admin",
  );

  return (
    <Layout
      user={user}
      activePage={page}
      navItems={visibleNav}
      onNavigate={navigate}
      onGlobalSearch={(q) => {
        setLibrarySearch(q);
        navigate("library");
      }}
      onSignOut={signOut}
      breadcrumbs={BREADCRUMBS[page]}
    >
      {page === "overview" ? (
        <OverviewPage
          user={user}
          onNavigate={navigate}
          onAskRecorded={recordAsk}
        />
      ) : page === "library" ? (
        <PolicyLibraryPage
          initialSearch={librarySearch}
          onAskAboutPolicy={(q) => {
            setAskPrefill(q);
            navigate("ask");
          }}
        />
      ) : page === "ask" ? (
        <AskPage
          initialQuestion={askPrefill}
          history={askHistory}
          onAskRecorded={recordAsk}
          onOpenHelpdesk={() => navigate("help")}
        />
      ) : page === "help" ? (
        <HelpdeskPage user={user} />
      ) : page === "data" ? (
        <MyDataPage />
      ) : page === "ack" ? (
        <AcknowledgementsPage />
      ) : page === "ops" && user.role === "admin" ? (
        <AdminOperationsPage />
      ) : page === "admin-policies" && user.role === "admin" ? (
        <AdminPoliciesPage />
      ) : page === "admin-audit" && user.role === "admin" ? (
        <AdminAuditPage />
      ) : page === "admin-roadmap" && user.role === "admin" ? (
        <AdminGovernanceRoadmapPage />
      ) : (
        <OverviewPage user={user} onNavigate={navigate} onAskRecorded={recordAsk} />
      )}
    </Layout>
  );
}
