import { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import AdminLayout from "../../components/AdminLayout";
import Badge from "../../components/Badge";
import CrimeMap from "../../components/CrimeMap";
import Icon from "../../components/Icon";
import { useAuth } from "../../AuthContext";
import { api } from "../../api";
import { fmtDate, fmtWhen, timeAgo } from "../../utils";

const JOB_LABEL = { police: "Police officer", journalist: "Journalist" };
const STATUS_LABEL = { active: "Visible on map", withdrawn: "Withdrawn", hidden: "Hidden by a moderator" };

export default function AdminUserDetail() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const [u, setU] = useState(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [showNid, setShowNid] = useState(false);
  const loadedFor = useRef(null);

  // Opening this page is written to the permanent audit log (it shows the NID).
  // The ref makes sure it loads (and logs) only once per visit, even in development mode.
  useEffect(() => {
    if (loadedFor.current === id) return;
    loadedFor.current = id;
    api(`/admin/users/${id}`).then((d) => setU(d.user)).catch((e) => setError(e.message));
  }, [id]);

  async function setVerified(action) {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await api(`/admin/investigators/${id}/${action}`, { method: "POST" });
      const verified = action === "verify";
      setU((prev) => ({
        ...prev,
        investigator: { ...prev.investigator, status: verified ? "verified" : "unverified", verifiedBy: verified ? me.username : null, verifiedAt: verified ? new Date().toISOString() : null },
      }));
      setInfo(verified ? `${u.username} is now a verified investigator.` : `${u.username} is no longer verified.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!confirm(`Reject ${u.username}'s verification request? The account stays unverified.`)) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await api(`/admin/investigators/${id}/reject`, { method: "POST" });
      setInfo(`Verification request rejected. ${u.username} remains unverified.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function makeAdmin(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await api(`/admin/users/${id}/make-admin`, { method: "POST", body: { password } });
      setU((prev) => ({ ...prev, role: "admin" }));
      setInfo(`${u.username} is now an admin. They must log in again.`);
      setPassword("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAdmin(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const d = await api(`/admin/users/${id}/remove-admin`, { method: "POST", body: { password } });
      setU((prev) => ({ ...prev, role: d.role }));
      setInfo(`${u.username} is no longer an admin (now: ${d.role}).`);
      setPassword("");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const inv = u?.investigator;
  const cardUrl = `/api/admin/users/${id}/id-card`;
  const title = inv ? (inv.status === "unverified" ? "Verify investigator" : "Investigator details") : "User details";

  const head = (
    <div className="page-head admin-head user-detail-head">
      <div className="breadcrumb">
        <Link to="/admin">Dashboard</Link>
        <Icon name="chevronRight" size={14} />
        <Link to="/admin/users">Users</Link>
        <Icon name="chevronRight" size={14} />
        <span>{u?.username || "User"}</span>
      </div>
      <h1>{title}</h1>
    </div>
  );

  return (
    <AdminLayout head={head}>
      {error && <p className="form-error" role="alert">{error}</p>}
      {info && <p className="info-banner" role="status">{info}</p>}
      {!u && !error && <p className="muted">Loading...</p>}

      {u && (
        <>
          <div className="admin-detail-grid">
            <div className="admin-detail-main">
              <section className="admin-profile-card card">
                <div className="admin-profile-head">
                  <span className="avatar-lg">{u.username.charAt(0).toUpperCase()}</span>
                  <div>
                    <div className="admin-profile-name">
                      <h2>{u.username}</h2>
                      {inv ? <Badge status={inv.status} jobType={inv.jobType} /> : u.role === "admin" ? <span className="badge admin">Admin</span> : null}
                    </div>
                    <p className="muted">
                      {inv && inv.status === "unverified" ? `Submitted ${timeAgo(u.createdAt)}` : `Member since ${fmtDate(u.createdAt)}`}
                    </p>
                  </div>
                </div>

                <div className="profile-rows detail-rows">
                  {inv && <div><span>Full name</span><strong>{inv.fullName}</strong></div>}
                  <div><span>Email</span><strong>{u.email}</strong></div>
                  <div><span>Role</span><strong>{inv ? JOB_LABEL[inv.jobType] || inv.jobType : u.role}</strong></div>
                  <div><span>Account ID</span><strong>#{u.id}</strong></div>
                  {inv && <div><span>Organization</span><strong>{inv.organization}</strong></div>}
                  {inv && <div><span>Job title / rank</span><strong>{inv.jobTitle}</strong></div>}
                  {inv && <div><span>Work ID number</span><strong>{inv.workIdNumber || "—"}</strong></div>}
                  <div className="nid-row">
                    <span>NID</span>
                    <strong>
                      {showNid ? <code>{u.nid || "—"}</code> : <span className="nid-mask">•••• •••• ••{u.nid ? u.nid.slice(-2) : "••"}</span>}
                      {u.nid && !showNid && (
                        <button type="button" className="btn btn-outline btn-sm reveal-btn" onClick={() => setShowNid(true)}>
                          <Icon name="eye" size={15} />
                          Reveal
                        </button>
                      )}
                    </strong>
                  </div>
                  {inv && <div><span>About</span><strong className="pre">{inv.about || "—"}</strong></div>}
                  <div><span>Joined</span><strong>{fmtWhen(u.createdAt)}</strong></div>
                  <div><span>Account</span><strong>{u.isActive ? "Active" : "Disabled"}</strong></div>
                </div>

                <div className="profile-note">
                  <Icon name="list" size={17} />
                  <span>Revealing the NID or ID card is written to the permanent audit log with your IP address.</span>
                </div>
              </section>
            </div>

            <aside className="admin-detail-side">
              {inv && (
                <section className="admin-side-card card">
                  <div className="admin-card-head">
                    <h2>ID card</h2>
                    <span className="soft-pill">Decrypted for admins only</span>
                  </div>
                  {inv.idCardMime?.startsWith("image/") ? (
                    <a href={cardUrl} target="_blank" rel="noreferrer" className="idcard-link">
                      <img className="idcard" src={cardUrl} alt={`ID card of ${u.username}`} />
                    </a>
                  ) : (
                    <a href={cardUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-block">
                      <Icon name="file" size={16} />
                      Open ID card (PDF)
                    </a>
                  )}
                  <p className="muted small-text">Uploaded image or PDF. Opening it is recorded in the audit log.</p>
                </section>
              )}

              {inv && (
                <section className="admin-side-card card">
                  <h2>Decision</h2>
                  <p className="muted small-text">Only verified investigators see exact locations and can contact reporters.</p>
                  <div className="decision-actions">
                    {inv.status === "unverified" ? (
                      <>
                        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setVerified("verify")}>
                          <Icon name="shieldCheck" size={17} />
                          Verify investigator
                        </button>
                        <button type="button" className="btn btn-danger-outline" disabled={busy} onClick={reject}>Reject</button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-danger-outline" disabled={busy} onClick={() => setVerified("revoke")}>
                        Revoke verification
                      </button>
                    )}
                  </div>
                </section>
              )}

              {u.role !== "admin" && (
                <form className="admin-danger-card" onSubmit={makeAdmin}>
                  <h2><Icon name="key" size={17} /> Make this user an admin</h2>
                  <p>Confirm with your own password. The action is written to the permanent log.</p>
                  <input type="password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                  <button className="btn btn-danger-outline" disabled={busy || !password}>Make admin</button>
                </form>
              )}

              {u.role === "admin" && String(me.id) === String(u.id) && (
                <p className="profile-note">This is you. You cannot remove your own admin rights; ask another admin.</p>
              )}

              {u.role === "admin" && String(me.id) !== String(u.id) && (
                <form className="admin-danger-card" onSubmit={removeAdmin}>
                  <h2><Icon name="key" size={17} /> Remove admin rights</h2>
                  <p>{u.username} keeps their account but loses all admin powers. Confirm with your own password. This is written to the permanent log.</p>
                  <input type="password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                  <button className="btn btn-danger-outline" disabled={busy || !password}>Remove admin rights</button>
                </form>
              )}
            </aside>
          </div>

          {u.role !== "admin" && (
            <section className="admin-extra-card card">
              <div className="admin-card-head">
                <h2>Last recorded location</h2>
                {u.lastLocation && <span className="muted small-text">Recorded {fmtWhen(u.lastLocation.updatedAt)} ({timeAgo(u.lastLocation.updatedAt)})</span>}
              </div>
              {u.lastLocation ? (
                <>
                  <p className="muted small-text">
                    {u.lastLocation.lat.toFixed(5)}, {u.lastLocation.lng.toFixed(5)}
                    {u.lastLocation.accuracy ? ` · accuracy about ${Math.round(u.lastLocation.accuracy)} m` : ""}
                    {" · "}
                    <a href={`https://www.openstreetmap.org/?mlat=${u.lastLocation.lat}&mlon=${u.lastLocation.lng}#map=16/${u.lastLocation.lat}/${u.lastLocation.lng}`} target="_blank" rel="noreferrer">Open in OpenStreetMap</a>
                  </p>
                  <div className="picker admin-picker">
                    <CrimeMap me={u.lastLocation} meLabel={`${u.username}'s last location`} flyTo={[u.lastLocation.lat, u.lastLocation.lng]} />
                  </div>
                  <p className="muted small-text">Only the latest point is stored. Viewing it was written to the permanent log.</p>
                </>
              ) : (
                <p className="muted">No location recorded yet. This person has not opened SafeVoice with location access allowed.</p>
              )}
            </section>
          )}

          <section className="admin-extra-card card">
            <div className="admin-card-head">
              <h2>Reports by this user</h2>
              <span className="muted">{u.reports.length}</span>
            </div>
            {u.reports.length === 0 && <p className="muted">None.</p>}
            <div className="admin-report-list">
              {u.reports.map((r) => (
                <div key={r.id} className="admin-report-row">
                  <div className="admin-report-row-head">
                    <strong>#{r.id} {r.typeLabel}</strong>
                    <span className={`status-pill ${r.status === "hidden" ? "hidden" : r.status === "active" ? "visible" : "withdrawn"}`}>{STATUS_LABEL[r.status] || r.status}</span>
                    <span className="muted small-text">{fmtWhen(r.occurred_at)}</span>
                  </div>
                  <p>{r.description}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </AdminLayout>
  );
}
