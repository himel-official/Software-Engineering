import { useEffect, useState } from "react";
import AdminLayout from "../../components/AdminLayout";
import Icon from "../../components/Icon";
import { api } from "../../api";
import { fmtWhen } from "../../utils";

export default function AdminLogs() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [integrity, setIntegrity] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/admin/logs?page=${page}`).then(setData).catch((e) => setError(e.message));
  }, [page]);

  useEffect(() => {
    api("/admin/logs/verify").then(setIntegrity).catch(() => {});
  }, []);

  async function check() {
    setIntegrity(null);
    try {
      setIntegrity(await api("/admin/logs/verify"));
    } catch (e) {
      setError(e.message);
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <AdminLayout
      title="Admin audit log"
      subtitle="Permanent record of admin activity, including IP addresses. Entries cannot be edited or deleted, and each one is chained to the previous entry by a hash so any tampering can be detected."
    >
      <div className="log-tools">
        <button type="button" className="btn btn-outline" onClick={check}>
          <Icon name="lock" size={17} />
          Check log integrity
        </button>
        {integrity && (
          integrity.ok ? (
            <span className="integrity-ok">
              <Icon name="check" size={17} />
              Chain intact: {integrity.count.toLocaleString("en-GB")} entries verified, no tampering found.
            </span>
          ) : (
            <span className="integrity-bad">Tampering detected at entry #{integrity.brokenAtId}!</span>
          )
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading...</p>}
      {data && (
        <>
          <div className="admin-table-wrap card">
            <table className="admin-table logs-table">
              <thead>
                <tr><th>#</th><th>Time</th><th>Event</th><th>IP address</th><th>Entry hash</th></tr>
              </thead>
              <tbody>
                {data.logs.map((l) => (
                  <tr key={l.id}>
                    <td>{l.id}</td>
                    <td className="nowrap">{fmtWhen(l.ts)}</td>
                    <td className="wrap">{l.message}</td>
                    <td><code className="pill-code">{l.ip || "—"}</code></td>
                    <td><code className="pill-code hash-code" title={l.hash}>{l.hash.slice(0, 10)}…</code></td>
                  </tr>
                ))}
                {data.logs.length === 0 && <tr><td colSpan={5} className="muted">No entries yet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="log-pagination">
            <button type="button" className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</button>
            <span>Page {page} of {pages}</span>
            <button type="button" className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older →</button>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
