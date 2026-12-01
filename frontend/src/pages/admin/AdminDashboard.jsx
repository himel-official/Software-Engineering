import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "../../components/AdminLayout";
import Icon from "../../components/Icon";
import { api } from "../../api";
import { fmtWhen, timeAgo } from "../../utils";

const STATS = [
  { key: "investigatorsPending", label: "Pending investigators", icon: "clock", to: "/admin/users?role=investigator&status=unverified", pending: true, link: "Review queue" },
  { key: "investigatorsVerified", label: "Verified investigators", icon: "shieldCheck", to: "/admin/users?role=investigator&status=verified" },
  { key: "users", label: "Regular users", icon: "users", to: "/admin/users?role=user" },
  { key: "reportsActive", label: "Active reports", icon: "flag", to: "/admin/reports" },
  { key: "chats", label: "Chats", icon: "message", to: "/admin/chats" },
  { key: "logEntries", label: "Audit log entries", icon: "list", to: "/admin/logs" },
];

const JOB_LABEL = { police: "Police officer", journalist: "Journalist" };

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [queue, setQueue] = useState([]);
  const [logs, setLogs] = useState([]);
  const [integrity, setIntegrity] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api("/admin/stats"),
      api("/admin/verification-queue"),
      api("/admin/logs?page=1"),
      api("/admin/logs/verify"),
    ])
      .then(([s, q, l, i]) => {
        setStats(s);
        setQueue(q.queue);
        setLogs(l.logs.slice(0, 4));
        setIntegrity(i);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function checkIntegrity() {
    setChecking(true);
    setError("");
    try {
      setIntegrity(await api("/admin/logs/verify"));
    } catch (e) {
      setError(e.message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <AdminLayout title="Admin dashboard" subtitle="Everything you do here is written to the permanent log.">
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="admin-stats">
        {STATS.map((c) => (
          <Link key={c.key} to={c.to} className={"admin-stat" + (c.pending ? " pending" : "")}>
            <span className="admin-stat-top">
              <span>{c.label}</span>
              <Icon name={c.icon} size={18} />
            </span>
            <strong>{stats ? (c.key === "logEntries" ? Number(stats[c.key]).toLocaleString("en-GB") : stats[c.key]) : "—"}</strong>
            {c.link && <span className="admin-stat-link">{c.link} <Icon name="arrowRight" size={14} /></span>}
          </Link>
        ))}
      </div>

      <div className="admin-dash-grid">
        <section className="admin-queue card">
          <div className="admin-card-head">
            <h2>Verification queue</h2>
            <span className="muted">{queue.length} waiting for an ID check</span>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table queue-table">
              <thead>
                <tr><th>Investigator</th><th>Role</th><th>Organization</th><th>Submitted</th></tr>
              </thead>
              <tbody>
                {queue.map((q) => (
                  <tr key={q.id}>
                    <td>
                      <Link to={`/admin/users/${q.id}`} className="queue-person">
                        <strong>{q.username}</strong>
                        <span>{q.fullName}</span>
                      </Link>
                    </td>
                    <td><span className={`role-pill ${q.jobType}`}>{JOB_LABEL[q.jobType] || q.jobType}</span></td>
                    <td>{q.organization}</td>
                    <td className="nowrap">{timeAgo(q.submittedAt)}</td>
                  </tr>
                ))}
                {queue.length === 0 && <tr><td colSpan={4} className="muted">Nothing waiting for review.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="admin-dash-side">
          <div className="integrity-note">
            <Icon name="link" size={18} />
            <span>
              {integrity?.ok
                ? `Log integrity verified: every entry is chained to the previous one (${integrity.count.toLocaleString("en-GB")} entries).`
                : integrity
                  ? "Log integrity check failed. Open the audit log for details."
                  : "Checking log integrity..."}
            </span>
          </div>

          <section className="recent-log card">
            <div className="admin-card-head">
              <h2>Recent audit log</h2>
            </div>
            <div className="recent-log-list">
              {logs.map((l) => (
                <div key={l.id} className="recent-log-item">
                  <span className="recent-log-icon">
                    <Icon name={l.action?.includes("ID_CARD") ? "eye" : l.action?.includes("NID") ? "idCard" : l.action?.includes("CHAT") ? "message" : l.action?.includes("REPORT") ? "flag" : "shield"} size={17} />
                  </span>
                  <div className="recent-log-text">
                    <strong>{l.message}</strong>
                    <span>{fmtWhen(l.ts)} · IP {l.ip || "—"}</span>
                    <code title={l.hash}>{l.hash.slice(0, 8)}…{l.hash.slice(-4)}</code>
                  </div>
                </div>
              ))}
              {logs.length === 0 && <p className="muted">No log entries yet.</p>}
            </div>
            <div className="recent-log-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={checkIntegrity} disabled={checking}>
                <Icon name="shieldCheck" size={16} />
                {checking ? "Checking..." : "Check log integrity"}
              </button>
              <Link to="/admin/logs" className="btn btn-outline btn-sm">Open full log</Link>
            </div>
          </section>
        </aside>
      </div>
    </AdminLayout>
  );
}
