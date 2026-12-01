import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ReportForm from "../components/ReportForm";
import Attachments from "../components/Attachments";
import Icon from "../components/Icon";
import { useMeta } from "../MetaContext";
import { api } from "../api";
import { fmtWhen } from "../utils";

const STATUS = { active: "Visible on map", withdrawn: "Withdrawn", hidden: "Hidden by a moderator" };
const STATUS_CLASS = { active: "visible", withdrawn: "withdrawn", hidden: "hidden" };

export default function MyReports() {
  const meta = useMeta();
  const [reports, setReports] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  const load = () => api("/reports/mine").then((d) => setReports(d.reports)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function withdraw(id) {
    if (!confirm("Remove this report from the map?")) return;
    try {
      await api(`/reports/${id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const typeOf = (key) => meta?.crimeTypes.find((t) => t.key === key);

  return (
    <div className="page wide my-reports-page">
      <div className="page-head row between">
        <div>
          <h1>My reports</h1>
          <p>Manage what appears on the map, your posting identity and the details of each report.</p>
        </div>
        <Link to="/report" className="btn btn-primary">
          <Icon name="plus" size={18} />
          New report
        </Link>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {!reports && <p className="muted">Loading...</p>}
      {reports && reports.length === 0 && (
        <div className="card empty">
          <strong>You have not reported anything yet</strong>
          <p className="muted">When you report a crime it will appear here.</p>
          <Link to="/report" className="btn btn-primary">Report a crime</Link>
        </div>
      )}

      <div className="my-report-list">
        {reports?.map((r) => {
          const t = typeOf(r.type);
          return (
            <article key={r.id} className="my-report card">
              {editing === r.id ? (
                <>
                  <div className="my-report-form-head">
                    <h2>Edit report</h2>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(null)}>Close</button>
                  </div>
                  <ReportForm
                    initial={r}
                    submitLabel="Save changes"
                    showAfter={false}
                    onCancel={() => setEditing(null)}
                    onSubmit={async (values) => {
                      await api(`/reports/${r.id}`, { method: "PUT", body: values });
                      setEditing(null);
                      load();
                    }}
                  />
                </>
              ) : (
                <>
                  <header className="my-report-head">
                    <div className="report-type">
                      <span className="crime-dot" style={{ background: t?.color }} />
                      {t?.label || r.type}
                    </div>
                    <span className={`status-pill ${STATUS_CLASS[r.status] || "withdrawn"}`}>{STATUS[r.status] || r.status}</span>
                  </header>

                  <div className="report-when">
                    Happened {fmtWhen(r.occurred_at)} · {r.is_public ? <span className="identity-tag public">Public profile</span> : <span className="identity-tag">Anonymous</span>}
                  </div>
                  <p className="report-desc">{r.description}</p>
                  <Attachments files={r.files} urlFor={(f) => `/api/reports/files/${f.id}`} />

                  {r.investigators_contacted > 0 && (
                    <div className="contact-banner">
                      <Icon name="message" size={17} />
                      <span>
                        <strong>{r.investigators_contacted}</strong> investigator{r.investigators_contacted === 1 ? "" : "s"} contacted you
                        about this report. See <Link to="/messages">Messages</Link>.
                      </span>
                    </div>
                  )}

                  {r.status !== "hidden" && (
                    <div className="my-report-actions">
                      <button type="button" className="btn btn-outline" onClick={() => setEditing(r.id)}>Edit</button>
                      {r.status === "active" && (
                        <button type="button" className="btn btn-danger-outline" onClick={() => withdraw(r.id)}>Remove from map</button>
                      )}
                    </div>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
