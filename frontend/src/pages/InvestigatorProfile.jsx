import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Badge from "../components/Badge";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { api } from "../api";
import { fmtDate } from "../utils";

export default function InvestigatorProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const isMe = user?.role === "investigator" && String(user.id) === String(id);

  useEffect(() => {
    setP(null);
    setError("");
    api(`/investigators/${encodeURIComponent(id)}`)
      .then((d) => { setP(d.profile); setBio(d.profile.bio || ""); })
      .catch((e) => setError(e.message));
  }, [id]);

  async function save(e) {
    e.preventDefault();
    setMsg("");
    try {
      await api("/investigators/me", { method: "PUT", body: { bio } });
      setP({ ...p, bio: bio.trim() });
      setMsg("Profile saved");
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="page profile-page">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!p && !error && <p className="muted">Loading...</p>}
      {p && (
        <>
          <section className="profile-hero card">
            <div className="avatar-lg">{p.username.charAt(0).toUpperCase()}</div>
            <div>
              <h1>{p.username}</h1>
              <div className="profile-badges">
                <Badge status={p.status} jobType={p.jobType} />
              </div>
            </div>
          </section>

          {isMe && p.status !== "verified" && (
            <p className="note warn">
              Your account is <strong>unverified</strong>. An administrator is checking your ID card. Until then you can browse the
              map but cannot contact reporters.
            </p>
          )}

          <section className="profile-about card">
            <h2>About</h2>
            <p className="pre profile-bio">{p.bio || <span className="muted">This investigator has not written anything yet.</span>}</p>

            <div className="profile-rows">
              <div><span>Role</span><strong>{p.jobType === "police" ? "Police officer" : "Journalist"}</strong></div>
              <div>
                <span>Verification</span>
                <strong>{p.status === "verified" ? `Verified by an administrator on ${fmtDate(p.verifiedAt)}` : "Not verified yet"}</strong>
              </div>
              <div><span>Member since</span><strong>{fmtDate(p.memberSince)}</strong></div>
              <div><span>Conversations started</span><strong>{p.conversations}</strong></div>
            </div>

            <div className="profile-note">
              <Icon name="lock" size={17} />
              <span>Real name, organization and ID documents are never shown here. Only administrators can see them.</span>
            </div>
          </section>

          {isMe && (
            <form className="profile-edit card" onSubmit={save}>
              <h2>Edit your public bio</h2>
              <p className="muted small-text">This text is visible on your public investigator profile.</p>
              <textarea
                rows={5}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell reporters who you are and what you investigate. Do not include private contact details."
              />
              <div className="row between">
                <small className="muted">{bio.length} / 500</small>
                <div className="row">
                  <button className="btn btn-primary">Save</button>
                  {msg && <span className={msg === "Profile saved" ? "ok" : "error"}>{msg}</span>}
                </div>
              </div>
            </form>
          )}

          <Link to="/messages" className="profile-back">Back to messages</Link>
        </>
      )}
    </div>
  );
}
