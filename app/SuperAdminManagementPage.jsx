"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckCircle2,
  Database,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  UserCog,
  Users,
  UserPlus,
  UserRoundMinus,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const adminPages = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Handover records", href: "/admin/handover-records", icon: FileText },
  { label: "Users & roles", href: "/admin/users-roles", icon: Users },
  { label: "Form settings", href: "/admin/form-settings", icon: Settings2 },
  { label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { label: "Audit log", href: "/admin/audit-log", icon: Search },
  { label: "Data & retention", href: "/admin/data-retention", icon: Database },
];

function formatRequestedAt(value) {
  return new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function SuperAdminManagementPage() {
  const router = useRouter();
  const { user, loading: authLoading, signOut } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [nurses, setNurses] = useState([]);
  const [pendingRemovals, setPendingRemovals] = useState([]);
  const [warning, setWarning] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const loadManagementData = useCallback(async () => {
    setLoading(true);
    setError("");
    setWarning("");
    try {
      const response = await fetch("/api/super-admin/management");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load administrator roles.");
      setAdmins(data.admins || []);
      setNurses(data.nurses || []);
      setPendingRemovals(data.pendingRemovals || []);
      setWarning(data.warning || "");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/sign-in");
      return;
    }
    if (user.wardRole !== "Super admin") {
      router.replace("/");
      return;
    }
    loadManagementData();
  }, [authLoading, user, router, loadManagementData]);

  async function submitAction(action, targetUserId) {
    const target = admins.find((item) => item.id === targetUserId)
      || nurses.find((item) => item.id === targetUserId);
    if (action === "remove") {
      const approvalNotice = admins.length > 2
        ? " Another Super Admin will need to approve this request."
        : " This will take effect immediately.";
      if (!window.confirm(`Remove Super Admin access from ${target?.name || "this user"}?${approvalNotice}`)) return;
    }

    setBusyId(targetUserId);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/management", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, targetUserId }),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 202) throw new Error(data.error || "Unable to update administrator roles.");
      setMessage(data.message);
      await loadManagementData();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusyId("");
    }
  }

  async function decideRemoval(removal, decision) {
    setBusyId(removal.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/super-admin/management/removals/${removal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to decide this removal request.");
      setMessage(data.message);
      await loadManagementData();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusyId("");
    }
  }

  async function handleSignOut() {
    if (!window.confirm(`Are you sure you want to sign out of the ${user.wardUnit} Super Admin dashboard?`)) return;
    try {
      await signOut();
      router.replace("/sign-in");
    } catch (signOutError) {
      setError(signOutError.message || "Unable to sign out.");
    }
  }

  if (authLoading || !user || user.wardRole !== "Super admin") {
    return <main className="wh-app wh-super-admin-page"><p className="wh-super-admin-loading">Checking Super Admin access…</p></main>;
  }

  const dashboardTitle = `${user.wardUnit} Super Admin Dashboard`;

  return (
    <main className="wh-app wh-super-admin-page">
      <header className="wh-topbar">
        <a className="wh-brand" href="/super-admin">
          <span className="wh-brand-mark"><ShieldCheck size={19} /></span>
          <span><strong>Super Admin</strong><small>Ward 3D {user.wardUnit} access control</small></span>
        </a>
        <div className="wh-topbar-title">{dashboardTitle}</div>
        <div className="wh-topbar-tools">
          <span className="wh-user-chip"><ShieldCheck size={16} /><span><strong>{user.name}</strong><small>Super admin</small></span></span>
          <button className="wh-icon-button wh-mobile-menu" onClick={() => setMenuOpen((open) => !open)} aria-label="Toggle navigation"><Menu size={20} /></button>
          <button className="wh-icon-button wh-signout" onClick={handleSignOut} aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </header>

      <div className="wh-workspace wh-super-admin-workspace">
        <aside className={`wh-sidebar wh-super-admin-sidebar ${menuOpen ? "open" : ""}`}>
          <Link className="wh-dashboard-brand" href="/super-admin"><strong>Super Admin</strong><small>Ward 3D {user.wardUnit} administration</small></Link>
          <div className="wh-sidebar-heading">SUPER ADMIN</div>
          <Link className="wh-side-link" href="/super-admin" onClick={() => setMenuOpen(false)}><ShieldCheck size={18} /><span>Access requests</span></Link>
          <Link className="wh-side-link active" href="/super-admin/administrators" onClick={() => setMenuOpen(false)}><UserCog size={18} /><span>Administrators</span></Link>
          <div className="wh-sidebar-heading">ADMIN PAGES</div>
          {adminPages.map(({ label, href, icon: Icon }) => (
            <Link className="wh-side-link" href={href} key={href} onClick={() => setMenuOpen(false)}>
              <Icon size={18} /><span>{label}</span>
            </Link>
          ))}
        </aside>

        <section className="wh-super-admin-content">
          <header className="wh-dashboard-header">
            <div>
              <h1>Administrator management</h1>
              <p>Manage Super Admin access for {user.wardUnit}. With more than two active admins, another must approve removals; with exactly two, removal is immediate. The last admin cannot be removed. Active Super Admins: {admins.length}.</p>
            </div>
            <div className="wh-super-admin-header-actions">
              <button className="wh-button secondary compact" onClick={loadManagementData} disabled={loading}><RefreshCw size={14} /> {loading ? "Refreshing…" : "Refresh"}</button>
            </div>
          </header>

          {error && <p className="wh-auth-error" role="alert">{error}</p>}
          {warning && <p className="wh-auth-error" role="alert">{warning}</p>}
          {message && <p className="wh-super-admin-success" role="status">{message}</p>}

          <article className="wh-panel wh-admin-panel wh-super-admin-requests wh-super-admin-management">
            <div className="wh-admin-panel-heading"><strong>ACTIVE SUPER ADMINS</strong><span>{admins.length} active</span></div>
            <div className="wh-table-wrap">
              <table className="wh-table wh-requests-table">
                <thead><tr><th>ADMINISTRATOR</th><th>STAFF ID</th><th>ACTION</th></tr></thead>
                <tbody>{admins.map((admin) => (
                  <tr key={admin.id}>
                    <td><strong>{admin.name}</strong><small className="wh-table-sub">{admin.email}</small></td>
                    <td>{admin.staffNumber || "Not set"}</td>
                    <td>
                      {admin.id === user.id
                        ? <span className="wh-super-admin-self-label">Your account</span>
                        : <button className="danger" disabled={busyId === admin.id} onClick={() => submitAction("remove", admin.id)}><UserRoundMinus size={14} /> Remove access</button>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
              {!loading && admins.length === 0 && <div className="wh-empty">No active Super Admin accounts were found.</div>}
              {loading && <div className="wh-empty">Loading administrator accounts…</div>}
            </div>
          </article>

          <article className="wh-panel wh-admin-panel wh-super-admin-requests wh-super-admin-management">
            <div className="wh-admin-panel-heading"><strong>PENDING REMOVAL APPROVALS</strong><span>{pendingRemovals.length} awaiting decision</span></div>
            <div className="wh-table-wrap">
              <table className="wh-table wh-requests-table">
                <thead><tr><th>ADMIN TO REMOVE</th><th>REQUESTED BY</th><th>REQUESTED</th><th>DECISION</th></tr></thead>
                <tbody>{pendingRemovals.map((removal) => (
                  <tr key={removal.id}>
                    <td><strong>{removal.target.name}</strong><small className="wh-table-sub">{removal.target.email}</small></td>
                    <td>{removal.requestedBy.name}</td>
                    <td>{formatRequestedAt(removal.requestedAt)}</td>
                    <td>
                      {removal.requestedBy.id === user.id || removal.target.id === user.id
                        ? <span className="wh-super-admin-self-label">Requires another Super Admin</span>
                        : <div className="wh-user-actions">
                          <button className="primary" disabled={busyId === removal.id} onClick={() => decideRemoval(removal, "APPROVE")}><CheckCircle2 size={14} /> Approve</button>
                          <button className="danger" disabled={busyId === removal.id} onClick={() => decideRemoval(removal, "DECLINE")}><XCircle size={14} /> Decline</button>
                        </div>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
              {!loading && pendingRemovals.length === 0 && <div className="wh-empty">There are no removal requests awaiting approval.</div>}
            </div>
          </article>

          <article className="wh-panel wh-admin-panel wh-super-admin-requests wh-super-admin-management">
            <div className="wh-admin-panel-heading"><strong>ELIGIBLE NURSES</strong><span>{nurses.length} active</span></div>
            <div className="wh-table-wrap">
              <table className="wh-table wh-requests-table">
                <thead><tr><th>NURSE</th><th>STAFF ID</th><th>CLINICAL ROLE</th><th>ACTION</th></tr></thead>
                <tbody>{nurses.map((nurse) => (
                  <tr key={nurse.id}>
                    <td><strong>{nurse.name}</strong><small className="wh-table-sub">{nurse.email}</small></td>
                    <td>{nurse.staffNumber || "Not set"}</td>
                    <td>{nurse.role}</td>
                    <td><button className="primary" disabled={busyId === nurse.id} onClick={() => submitAction("promote", nurse.id)}><UserPlus size={14} /> Make Super Admin</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!loading && nurses.length === 0 && <div className="wh-empty">There are no active non-admin nurse accounts to promote.</div>}
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
