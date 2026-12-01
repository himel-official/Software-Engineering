import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Badge from "../components/Badge";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { useTheme } from "../ThemeContext";
import { api } from "../api";
import { fmtDate } from "../utils";

const TABS = [
  { id: "account", label: "Account", icon: "user" },
  { id: "security", label: "Security", icon: "lock" },
  { id: "preferences", label: "Preferences", icon: "bell" },
];

const ROLE_LABEL = { user: "Citizen reporter", investigator: "Investigator", admin: "Administrator" };

export default function ProfileSettings() {
  const { user, updateProfile, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [tab, setTab] = useState("account");
  const [account, setAccount] = useState({ username: user.username, email: user.email });
  const [accountMsg, setAccountMsg] = useState("");
  const [accountError, setAccountError] = useState("");
  const [saving, setSaving] = useState(false);

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [bio, setBio] = useState("");
  const [bioMsg, setBioMsg] = useState("");
  const [bioError, setBioError] = useState("");
  const [bioBusy, setBioBusy] = useState(false);

  const [permission, setPermission] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  const [location, setLocation] = useState("unknown");
  const [geoMsg, setGeoMsg] = useState("");

  const isInvestigator = user.role === "investigator";
  const tabs = isInvestigator ? [...TABS, { id: "public", label: "Public profile", icon: "shield" }] : TABS;

  useEffect(() => {
    if (!isInvestigator) return;
    api(`/investigators/${user.id}`).then((d) => setBio(d.profile.bio || "")).catch(() => {});
  }, [isInvestigator, user.id]);

  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" }).then((s) => {
      setLocation(s.state);
      s.onchange = () => setLocation(s.state);
    }).catch(() => {});
  }, []);

  async function saveAccount(e) {
    e.preventDefault();
    setAccountError("");
    setAccountMsg("");
    setSaving(true);
    try {
      await updateProfile(account);
      setAccountMsg("Account details updated.");
    } catch (err) {
      setAccountError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwError("");
    setPwMsg("");
    if (pw.next !== pw.confirm) return setPwError("New password and confirmation do not match.");
    setPwBusy(true);
    try {
      await api("/auth/change-password", { method: "POST", body: { currentPassword: pw.current, newPassword: pw.next } });
      setPw({ current: "", next: "", confirm: "" });
      setPwMsg("Password changed. All other devices have been signed out.");
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwBusy(false);
    }
  }

  async function signOutOthers() {
    if (!confirm("Sign out of SafeVoice on every other device?")) return;
    setPwError("");
    setPwMsg("");
    try {
      await api("/auth/logout-others", { method: "POST" });
      setPwMsg("Other devices have been signed out.");
    } catch (err) {
      setPwError(err.message);
    }
  }

  async function saveBio(e) {
    e.preventDefault();
    setBioError("");
    setBioMsg("");
    setBioBusy(true);
    try {
      await api("/investigators/me", { method: "PUT", body: { bio } });
      setBioMsg("Public profile updated.");
    } catch (err) {
      setBioError(err.message);
    } finally {
      setBioBusy(false);
    }
  }

  async function enableNotifications() {
    if (typeof Notification === "undefined") return;
    setPermission(await Notification.requestPermission());
  }

  function checkLocation() {
    if (!navigator.geolocation) return setGeoMsg("Your browser does not support location.");
    setGeoMsg("Checking your location...");
    navigator.geolocation.getCurrentPosition(
      () => setGeoMsg("Location access is working. Nearby crime alerts are enabled."),
      () => setGeoMsg("Location is blocked. Allow it in your browser settings to get nearby alerts.")
    );
  }

  async function signOut() {
    await logout();
    navigate("/");
  }

  const roleLabel = isInvestigator
    ? (user.investigator?.jobType === "journalist" ? "Journalist" : "Police officer")
    : ROLE_LABEL[user.role] || user.role;

  return (
    <div className="page wide settings-page">
      <div className="page-head">
        <h1>Profile & settings</h1>
        <p>Manage your account, password and preferences.</p>
      </div>

      <section className="settings-hero card">
        <span className="avatar-lg settings-avatar">{user.username.charAt(0).toUpperCase()}</span>
        <div className="settings-hero-text">
          <div className="settings-name">
            <h2>{user.username}</h2>
            {isInvestigator ? <Badge status={user.investigator?.status} jobType={user.investigator?.jobType} /> : user.role === "admin" ? <span className="badge admin">Admin</span> : <span className="badge job">Citizen</span>}
          </div>
          <p>{user.email}</p>
          <span className="settings-meta">{roleLabel} · Member since {user.createdAt ? fmtDate(user.createdAt) : "—"}</span>
        </div>
        <Link to="/" className="btn btn-outline btn-sm settings-home">Back to site</Link>
      </section>

      <div className="settings-layout">
        <nav className="settings-nav card" aria-label="Settings sections">
          {tabs.map((t) => (
            <button key={t.id} type="button" className={tab === t.id ? "active" : ""} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={18} />
              {t.label}
            </button>
          ))}
          <button type="button" className="settings-signout" onClick={signOut}>
            <Icon name="logout" size={18} />
            Sign out
          </button>
        </nav>

        <main className="settings-content">
          {tab === "account" && (
            <>
              <section className="card settings-card">
                <div className="settings-card-head">
                  <div>
                    <h2>Account details</h2>
                    <p>This is how you sign in. Your email and username are never shown on anonymous reports.</p>
                  </div>
                </div>
                {accountError && <p className="form-error" role="alert">{accountError}</p>}
                {accountMsg && <p className="info-banner" role="status">{accountMsg}</p>}
                <form className="settings-form" onSubmit={saveAccount}>
                  <label>
                    Username
                    <input value={account.username} onChange={(e) => setAccount({ ...account, username: e.target.value })} autoComplete="username" maxLength={20} />
                    <small>3–20 letters, numbers or underscores. Usernames do not have to be unique.</small>
                  </label>
                  <label>
                    Email
                    <input type="email" value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} autoComplete="email" maxLength={120} />
                    <small>You use this email to sign in. It must be unique.</small>
                  </label>
                  <div className="settings-actions">
                    <button className="btn btn-primary" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button>
                  </div>
                </form>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head"><h2>Account information</h2></div>
                <div className="profile-rows settings-rows">
                  <div><span>Role</span><strong>{roleLabel}</strong></div>
                  <div><span>Account status</span><strong>Active</strong></div>
                  <div><span>Member since</span><strong>{user.createdAt ? fmtDate(user.createdAt) : "—"}</strong></div>
                  <div><span>National ID (NID)</span><strong>Encrypted — contact an administrator if it is wrong</strong></div>
                </div>
              </section>
            </>
          )}

          {tab === "security" && (
            <>
              <section className="card settings-card">
                <div className="settings-card-head">
                  <div>
                    <h2>Change password</h2>
                    <p>Use at least 10 characters. Changing it signs you out everywhere else.</p>
                  </div>
                </div>
                {pwError && <p className="form-error" role="alert">{pwError}</p>}
                {pwMsg && <p className="info-banner" role="status">{pwMsg}</p>}
                <form className="settings-form" onSubmit={changePassword}>
                  <label>
                    Current password
                    <input type={showPw ? "text" : "password"} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" />
                  </label>
                  <label>
                    New password
                    <input type={showPw ? "text" : "password"} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
                  </label>
                  <label>
                    Confirm new password
                    <input type={showPw ? "text" : "password"} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" />
                  </label>
                  <label className="settings-check">
                    <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
                    Show passwords
                  </label>
                  <div className="settings-actions">
                    <button className="btn btn-primary" disabled={pwBusy || !pw.current || !pw.next || !pw.confirm}>{pwBusy ? "Changing..." : "Change password"}</button>
                  </div>
                </form>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head">
                  <div>
                    <h2>Active sessions</h2>
                    <p>If you signed in somewhere you do not recognise, end those sessions now. This device stays signed in.</p>
                  </div>
                </div>
                <button type="button" className="btn btn-outline" onClick={signOutOthers}>
                  <Icon name="logout" size={17} />
                  Sign out other devices
                </button>
              </section>
            </>
          )}

          {tab === "preferences" && (
            <>
              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>Appearance</h2><p>Choose how SafeVoice looks on this device.</p></div></div>
                <div className="theme-choices">
                  <button type="button" className={"theme-choice" + (theme === "light" ? " active" : "")} onClick={() => setTheme("light")}>
                    <span className="theme-choice-icon"><Icon name="sun" size={22} /></span>
                    <strong>Light</strong>
                    <small>Warm and bright</small>
                  </button>
                  <button type="button" className={"theme-choice" + (theme === "dark" ? " active" : "")} onClick={() => setTheme("dark")}>
                    <span className="theme-choice-icon"><Icon name="moon" size={22} /></span>
                    <strong>Dark</strong>
                    <small>Easy on the eyes</small>
                  </button>
                </div>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>Alerts & location</h2><p>Nearby crime alerts are based on your latest location while SafeVoice is open.</p></div></div>
                <div className="preference-row">
                  <div><strong>Browser notifications</strong><span className="muted small-text">Show a pop-up for new crime alerts while SafeVoice is open.</span></div>
                  {permission === "granted" ? <span className="preference-ok">Enabled</span> : permission === "denied" ? <span className="preference-bad">Blocked in browser</span> : permission === "unsupported" ? <span className="muted">Not supported</span> : <button type="button" className="btn btn-outline btn-sm" onClick={enableNotifications}>Enable</button>}
                </div>
                <div className="preference-row">
                  <div><strong>Location access</strong><span className="muted small-text">{location === "granted" ? "Allowed" : location === "denied" ? "Blocked in browser settings" : "The browser will ask when needed"}</span></div>
                  <button type="button" className="btn btn-outline btn-sm" onClick={checkLocation}>
                    <Icon name="crosshair" size={15} />
                    Check
                  </button>
                </div>
                {geoMsg && <p className="muted small-text">{geoMsg}</p>}
              </section>
            </>
          )}

          {tab === "public" && isInvestigator && (
            <section className="card settings-card">
              <div className="settings-card-head">
                <div>
                  <h2>Public investigator profile</h2>
                  <p>Reporters can see this text when you contact them. Real name, organization and ID documents are never shown.</p>
                </div>
                <Link to={`/investigators/${user.id}`} className="btn btn-outline btn-sm">View public profile</Link>
              </div>
              {bioError && <p className="form-error" role="alert">{bioError}</p>}
              {bioMsg && <p className="info-banner" role="status">{bioMsg}</p>}
              <form className="settings-form" onSubmit={saveBio}>
                <label>
                  About you
                  <textarea rows={5} maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell reporters what you investigate. Do not include private contact details." />
                  <small>{bio.length} / 500</small>
                </label>
                <div className="settings-actions">
                  <button className="btn btn-primary" disabled={bioBusy}>{bioBusy ? "Saving..." : "Save public profile"}</button>
                </div>
              </form>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
