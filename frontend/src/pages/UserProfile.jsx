import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Attachments from "../components/Attachments";
import Badge from "../components/Badge";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { useMeta } from "../MetaContext";
import { api } from "../api";
import { fmtDate, fmtWhen, timeAgo } from "../utils";

const STATUS = { active: "Visible on map", withdrawn: "Withdrawn", hidden: "Hidden by a moderator" };
const STATUS_CLASS = { active: "visible", withdrawn: "withdrawn", hidden: "hidden" };
const ROLE = { user: "Citizen reporter", admin: "Administrator" };

export default function UserProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const meta = useMeta();
  const userId = id || user?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    setData(null);
    setError("");
    api(`/users/${userId}/profile`).then(setData).catch((e) => setError(e.message));
  }, [userId]);

  if (!userId) return <Navigate to="/login" replace />;
  if (error) return <div className="page social-profile-page"><p className="form-error" role="alert">{error}</p></div>;
  if (!data) return <div className="page social-profile-page"><p className="muted">Loading profile...</p></div>;

  const p = data.profile;
  const posts = data.posts;
  const self = p.isSelf;
  const colorOf = (key) => meta?.crimeTypes.find((t) => t.key === key)?.color || "#EF4444";
  const labelOf = (key) => meta?.crimeTypes.find((t) => t.key === key)?.label || key;
  const seriousOf = (key) => !!meta?.crimeTypes.find((t) => t.key === key)?.permanent;
  const roleLabel = p.role === "investigator"
    ? (p.investigator?.jobType === "journalist" ? "Journalist" : "Police officer")
    : ROLE[p.role] || p.role;

  return (
    <div className="page social-profile-page">
      <section className="profile-cover">
        <div className="profile-cover-pattern" />
      </section>
      <div className="profile-identity">
        <span className="profile-avatar-xl">
          {p.avatar ? <img src={p.avatar} alt="" /> : p.username.charAt(0).toUpperCase()}
        </span>
        <div className="profile-title">
          <div className="profile-title-row">
            <h1>{p.username}</h1>
            {p.role === "investigator" ? (
              <Badge status={p.investigator?.status} jobType={p.investigator?.jobType} />
            ) : p.role === "admin" ? (
              <span className="badge admin">Admin</span>
            ) : (
              <span className="badge job">Citizen</span>
            )}
            {self && <span className="profile-you">This is you</span>}
          </div>
          <p>{roleLabel} · Member since {fmtDate(p.createdAt)}</p>
        </div>
        <div className="profile-head-actions">
          {self && (
            <>
              <Link to="/settings" className="btn btn-outline btn-sm">
                <Icon name="settings" size={16} />
                Edit profile
              </Link>
              {(user.role === "user" || user.role === "investigator") && (
                <Link to="/report" className="btn btn-primary btn-sm">
                  <Icon name="plus" size={16} />
                  New report
                </Link>
              )}
            </>
          )}
        </div>
      </div>
      <div className="social-profile-layout">
        <aside className="profile-intro card">
          <h2>Intro</h2>
          <div className="profile-intro-rows">
            <div><Icon name="user" size={17} /><span>{roleLabel}</span></div>
            <div><Icon name="clock" size={17} /><span>Joined {fmtDate(p.createdAt)}</span></div>
            <div><Icon name="flag" size={17} /><span>{p.postCount} {p.postCount === 1 ? "post" : "posts"}{self ? "" : " public"}</span></div>
            {self && p.email && <div><Icon name="message" size={17} /><span>{p.email}</span></div>}
            {p.role === "investigator" && p.investigator && (
              <div><Icon name="shieldCheck" size={17} /><span>{p.investigator.status === "verified" ? "Verified investigator" : "Unverified investigator"}</span></div>
            )}
          </div>

          {p.investigator?.bio && (
            <div className="profile-intro-bio">
              <h3>About</h3>
              <p className="pre">{p.investigator.bio}</p>
            </div>
          )}

          <div className="profile-intro-note">
            <Icon name="lock" size={15} />
            <span>{self ? "Only you can see your anonymous posts on this page. Others see the public posts you chose to share." : "Only public posts and public profile details are shown here."}</span>
          </div>
        </aside>

        <section className="profile-posts">
          <div className="profile-posts-head">
            <div>
              <h2>Posts</h2>
              <p>{self ? "Everything you have posted." : `Public posts from ${p.username}.`}</p>
            </div>
            <span className="profile-post-count">{p.postCount}</span>
          </div>

          {posts.length === 0 && (
            <div className="card empty">
              <strong>{self ? "You have not posted anything yet" : "No public posts yet"}</strong>
              <p className="muted">{self ? "When you report a crime, it will appear here." : "This person has not shared any public reports."}</p>
              {self && (user.role === "user" || user.role === "investigator") && (
                <Link to="/report" className="btn btn-primary">Report a crime</Link>
              )}
            </div>
          )}

          <div className="profile-post-list">
            {posts.map((r) => {
              const color = colorOf(r.type);
              const active = r.status === "active";
              return (
                <article key={r.id} className="report-card feed-post profile-post">
                  <header className="report-card-top">
                    <span className="feed-avatar" style={{ background: `${color}1f`, color, boxShadow: "none" }}>
                      <span className="crime-dot" style={{ background: color }} />
                    </span>
                    <div className="feed-head-main">
                      <div className="feed-head-line">
                        <span className="report-type">
                          {labelOf(r.type)}
                          {seriousOf(r.type) && <span className="tag serious">Serious</span>}
                        </span>
                        <span className="report-age">{timeAgo(r.created_at)}</span>
                      </div>
                      <div className="report-when">
                        <span className="feed-anon">
                          {r.is_public ? <><Icon name="user" size={12} /> Public profile post</> : <><Icon name="shield" size={12} /> Anonymous post</>}
                        </span>
                        <span className="feed-when">Happened {fmtWhen(r.occurred_at)}</span>
                      </div>
                    </div>
                    {self && <span className={`status-pill ${STATUS_CLASS[r.status] || "withdrawn"}`}>{STATUS[r.status] || r.status}</span>}
                  </header>
                  <p className="report-desc">{r.description}</p>
                  <Attachments files={r.files} urlFor={(f) => `/api/reports/files/${f.id}`} />
                  {active && (
                    <div className="report-actions">
                      <Link to={`/?report=${r.id}`} className="btn btn-outline btn-sm map-btn">
                        <Icon name="mapPin" size={16} />
                        Show on map
                      </Link>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
