import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "../../components/AdminLayout";
import { useMeta } from "../../MetaContext";
import { api } from "../../api";
import { fmtWhen } from "../../utils";

export default function AdminReports() {
  const meta = useMeta();
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");
  const load = () => api("/admin/reports").then((d) => setReports(d.reports)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function act(id, action) {
    try {
      await api(`/admin/reports/${id}/${action}`, { method: "POST" });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const color = (key) => meta?.crimeTypes.find((t) => t.key === key)?.color || "#EF4444";

  return (
    <AdminLayout
      title="Reports"
      subtitle="Hide reports that are abusive, fake or contain personal details. Hiding is written to the permanent log."
    >
      {error && <p className="form-error" role="alert">{error}</p>}
      {!reports && <p className="muted">Loading...</p>}
      {reports && (
        <div className="admin-table-wrap card">
          <table className="admin-table reports-table">
            <thead>
              <tr><th>ID</th><th>Type</th><th>Reporter</th><th>When</th><th>Description</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>
                    <span className="table-type">
                      <span className="crime-dot" style={{ background: color(r.type) }} />
                      {r.typeLabel}
                    </span>
                  </td>
                  <td><Link to={`/admin/users/${r.user_id}`}>{r.username}</Link></td>
                  <td className="nowrap">{fmtWhen(r.occurred_at)}</td>
                  <td className="wrap description-cell">{r.description}</td>
                  <td><span className={`status-pill ${r.status === "hidden" ? "hidden" : "visible"}`}>{r.status}</span></td>
                  <td className="action-cell">
                    {r.status === "hidden" ? (
                      <button className="btn btn-outline btn-sm" onClick={() => act(r.id, "unhide")}>Restore</button>
                    ) : (
                      <button className="btn btn-danger-outline btn-sm" onClick={() => act(r.id, "hide")}>Hide</button>
                    )}
                  </td>
                </tr>
              ))}
              {reports.length === 0 && <tr><td colSpan={7} className="muted">No reports yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
