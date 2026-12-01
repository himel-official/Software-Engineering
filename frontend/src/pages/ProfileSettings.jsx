import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Badge from "../components/Badge";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { useTheme } from "../ThemeContext";
import { useAppSettings } from "../AppSettingsContext";
import { useBasemap } from "../components/MapLayers";
import { MAP_LAYERS } from "../components/mapStyles";
import { api } from "../api";
import { fmtDate, fmtWhen } from "../utils";

const TABS = [
  { id: "account", label: "Account", icon: "user" },
  { id: "security", label: "Security", icon: "lock" },
  { id: "preferences", label: "App settings", icon: "settings" },
];

const ROLE_LABEL = { user: "Citizen reporter", investigator: "Investigator", admin: "Administrator" };

export default function ProfileSettings() {
  const { user, updateProfile, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { settings, update: updateSettings, reset: resetSettings } = useAppSettings();
  const [mapStyle, setMapStyle] = useBasemap("satellite");
  const navigate = useNavigate();
  const [tab, setTab] = useState("account");
  const [account, setAccount] = useState({ username: user.username, email: user.email });
  const [accountMsg, setAccountMsg] = useState("");
  const [accountError, setAccountError] = useState("");
  const [saving, setSaving] = useState(false);
  const avatarInput = useRef(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState("");
  const [avatarError, setAvatarError] = useState("");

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
  const [appMsg, setAppMsg] = useState("");
  const [security, setSecurity] = useState(null);
  const [securityError, setSecurityError] = useState("");
  const [verifyMsg, setVerifyMsg] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [devVerifyUrl, setDevVerifyUrl] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [exportError, setExportError] = useState("");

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

  function loadSecurity() {
    setSecurityError("");
    api("/auth/security").then(setSecurity).catch((e) => setSecurityError(e.message));
  }

  useEffect(() => {
    loadSecurity();
  }, [user]);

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

  async function uploadAvatar(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError("");
    setAvatarMsg("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return setAvatarError("Choose a JPG, PNG or WebP image.");
    }
    if (file.size > 5 * 1024 * 1024) return setAvatarError("Profile photo must be under 5 MB.");
    const data = new FormData();
    data.append("avatar", file);
    setAvatarBusy(true);
    try {
      await api("/users/me/avatar", { method: "POST", body: data });
      await refreshUser();
      setAvatarMsg("Profile photo updated.");
    } catch (err) {
      setAvatarError(err.message);
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (!confirm("Remove your profile photo?")) return;
    setAvatarError("");
    setAvatarMsg("");
    setAvatarBusy(true);
    try {
      await api("/users/me/avatar", { method: "DELETE" });
      await refreshUser();
      setAvatarMsg("Profile photo removed.");
    } catch (err) {
      setAvatarError(err.message);
    } finally {
      setAvatarBusy(false);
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
      loadSecurity();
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
      loadSecurity();
    } catch (err) {
      setPwError(err.message);
    }
  }

  async function resendVerification() {
    setVerifyError("");
    setVerifyMsg("");
    setDevVerifyUrl("");
    setVerifyBusy(true);
    try {
      const d = await api("/auth/resend-verification", { method: "POST" });
      setVerifyMsg(d.alreadyVerified ? "Your email is already verified." : "Verification email sent. Check your inbox.");
      if (d.devVerifyUrl) setDevVerifyUrl(d.devVerifyUrl);
      await refreshUser();
    } catch (err) {
      setVerifyError(err.message);
    } finally {
      setVerifyBusy(false);
    }
  }

  async function downloadData() {
    setExportError("");
    setExportMsg("");
    setExporting(true);
    try {
      const data = await api("/auth/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `safevoice-data-${user.username}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMsg("Your data export has been downloaded.");
    } catch (err) {
      setExportError(err.message);
    } finally {
      setExporting(false);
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

  function resetPreferences() {
    if (!confirm("Reset your app preferences? Theme and map style will return to their defaults.")) return;
    resetSettings();
    setTheme("light");
    setMapStyle("satellite");
    setAppMsg("App preferences reset.");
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
        <span className="avatar-lg settings-avatar">
          {user.avatar ? <img src={user.avatar} alt="" /> : user.username.charAt(0).toUpperCase()}
        </span>
        <div className="settings-hero-text">
          <div className="settings-name">
            <h2>{user.username}</h2>
            {isInvestigator ? <Badge status={user.investigator?.status} jobType={user.investigator?.jobType} /> : user.role === "admin" ? <span className="badge admin">Admin</span> : <span className="badge job">Citizen</span>}
          </div>
          <p>{user.email}</p>
          <span className="settings-meta">{roleLabel} · Member since {user.createdAt ? fmtDate(user.createdAt) : "—"}</span>
        </div>
        <div className="settings-hero-actions">
          <Link to="/profile" className="btn btn-outline btn-sm">View profile</Link>
          <Link to="/" className="btn btn-outline btn-sm settings-home">Back to site</Link>
        </div>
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
                    <h2>Profile photo</h2>
                    <p>Shown in the navbar and on posts where you choose to show your profile. Your real identity is never revealed.</p>
                  </div>
                </div>
                {avatarError && <p className="form-error" role="alert">{avatarError}</p>}
                {avatarMsg && <p className="info-banner" role="status">{avatarMsg}</p>}
                <div className="avatar-settings">
                  <span className="avatar-lg settings-avatar avatar-preview">
                    {user.avatar ? <img src={user.avatar} alt="Your profile photo" /> : user.username.charAt(0).toUpperCase()}
                  </span>
                  <div className="avatar-settings-actions">
                    <input
                      ref={avatarInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      hidden
                      onChange={uploadAvatar}
                    />
                    <div className="settings-actions">
                      <button type="button" className="btn btn-outline btn-sm" disabled={avatarBusy} onClick={() => avatarInput.current?.click()}>
                        <Icon name="camera" size={16} />
                        {user.avatar ? "Change photo" : "Upload photo"}
                      </button>
                      {user.avatar && (
                        <button type="button" className="btn btn-danger-outline btn-sm" disabled={avatarBusy} onClick={removeAvatar}>
                          Remove
                        </button>
                      )}
                    </div>
                    <small className="muted">JPG, PNG or WebP · max 5 MB</small>
                  </div>
                </div>
              </section>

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
                  <div><span>Email status</span><strong>{user.emailVerified ? "Verified" : "Not verified"}</strong></div>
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
                    <h2>Security review</h2>
                    <p>A quick check of the security settings on your account.</p>
                  </div>
                  <span className={"security-score " + (security?.emailVerified && (security?.activeSessions || 0) <= 1 ? "good" : "warn")}>
                    <Icon name={security?.emailVerified && (security?.activeSessions || 0) <= 1 ? "shieldCheck" : "alertTriangle"} size={15} />
                    {security?.emailVerified && (security?.activeSessions || 0) <= 1 ? "Good" : "Review needed"}
                  </span>
                </div>
                {securityError && <p className="form-error" role="alert">{securityError}</p>}
                {verifyError && <p className="form-error" role="alert">{verifyError}</p>}
                {verifyMsg && (
                  <div className="auth-simple-message">
                    <Icon name="message" size={17} />
                    <span>{verifyMsg}</span>
                    {devVerifyUrl && <a href={devVerifyUrl} className="dev-link">Open verification link (development)</a>}
                  </div>
                )}
                <div className="security-checks">
                  <div className={user.emailVerified ? "good" : "warn"}>
                    <Icon name={user.emailVerified ? "check" : "alertTriangle"} size={18} />
                    <span><strong>Email address</strong><small>{user.emailVerified ? "Verified" : "Not verified yet"}</small></span>
                    {!user.emailVerified && <button type="button" className="btn btn-outline btn-sm" onClick={resendVerification} disabled={verifyBusy}>{verifyBusy ? "Sending..." : "Resend"}</button>}
                  </div>
                  <div className="good">
                    <Icon name="key" size={18} />
                    <span><strong>Password</strong><small>{security?.passwordChangedAt ? `Last changed ${fmtWhen(security.passwordChangedAt)}` : "Password is set"}</small></span>
                  </div>
                  <div className={(security?.activeSessions || 0) > 1 ? "warn" : "good"}>
                    <Icon name="users" size={18} />
                    <span><strong>Active sessions</strong><small>{security ? `${security.activeSessions} active session${security.activeSessions === 1 ? "" : "s"}` : "Checking..."}</small></span>
                    {security?.activeSessions > 1 && <button type="button" className="btn btn-outline btn-sm" onClick={signOutOthers}>Secure</button>}
                  </div>
                  <div className="good">
                    <Icon name="clock" size={18} />
                    <span><strong>Last sign-in</strong><small>{security?.lastLoginAt ? fmtWhen(security.lastLoginAt) : "Not recorded yet"}</small></span>
                  </div>
                  <div className="good">
                    <Icon name="lock" size={18} />
                    <span><strong>Encryption</strong><small>NID, investigator ID cards and chats are encrypted</small></span>
                  </div>
                  <div className="good">
                    <Icon name="list" size={18} />
                    <span><strong>Admin access log</strong><small>Every admin look is permanently logged</small></span>
                  </div>
                </div>
              </section>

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
                <div className="session-list">
                  {!security && <p className="muted small-text">Loading sessions...</p>}
                  {security?.sessions?.length === 0 && <p className="muted small-text">No active sessions found.</p>}
                  {security?.sessions?.map((s, i) => (
                    <div key={i} className={"session-row" + (s.current ? " current" : "")}>
                      <Icon name={s.current ? "user" : "message"} size={17} />
                      <div>
                        <strong>{s.current ? "This device" : "Other device"}</strong>
                        <small>Signed in {fmtWhen(s.createdAt)} · expires {fmtWhen(s.expiresAt)}</small>
                      </div>
                      {s.current && <span className="session-current">Current</span>}
                    </div>
                  ))}
                </div>
                <div className="settings-actions">
                  <button type="button" className="btn btn-outline" onClick={signOutOthers} disabled={!security || security.activeSessions <= 1}>
                    <Icon name="logout" size={17} />
                    Sign out other devices
                  </button>
                </div>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head">
                  <div>
                    <h2>Download my data</h2>
                    <p>Download your account details, reports, chats and alert history as a JSON file. Encrypted NID and file contents are not included.</p>
                  </div>
                </div>
                {exportError && <p className="form-error" role="alert">{exportError}</p>}
                {exportMsg && <p className="info-banner" role="status">{exportMsg}</p>}
                <button type="button" className="btn btn-outline" onClick={downloadData} disabled={exporting}>
                  <Icon name="download" size={17} />
                  {exporting ? "Preparing..." : "Download my data"}
                </button>
              </section>
            </>
          )}

          {tab === "preferences" && (
            <>
              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>Appearance</h2><p>Choose how SafeVoice looks on this device.</p></div></div>
                {appMsg && <p className="info-banner" role="status">{appMsg}</p>}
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
                <div className="setting-row">
                  <div><strong>Default map style</strong><span className="muted small-text">The layer used when you open a map.</span></div>
                  <select className="settings-select" value={mapStyle} onChange={(e) => setMapStyle(e.target.value)}>
                    {MAP_LAYERS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </div>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>Display</h2><p>Control distances, time and motion across the app.</p></div></div>
                <div className="setting-row">
                  <div><strong>Distance units</strong><span className="muted small-text">Used for crime distances and alert radius.</span></div>
                  <div className="seg settings-seg">
                    <button type="button" className={settings.units === "km" ? "on" : ""} onClick={() => updateSettings({ units: "km" })}>Kilometres</button>
                    <button type="button" className={settings.units === "mi" ? "on" : ""} onClick={() => updateSettings({ units: "mi" })}>Miles</button>
                  </div>
                </div>
                <div className="setting-row">
                  <div><strong>Time format</strong><span className="muted small-text">Applies to reports, alerts and messages.</span></div>
                  <div className="seg settings-seg">
                    <button type="button" className={!settings.hour12 ? "on" : ""} onClick={() => updateSettings({ hour12: false })}>24-hour</button>
                    <button type="button" className={settings.hour12 ? "on" : ""} onClick={() => updateSettings({ hour12: true })}>12-hour</button>
                  </div>
                </div>
                <div className="setting-row">
                  <div><strong>Reduce motion</strong><span className="muted small-text">Turn off most animations and transitions.</span></div>
                  <label className="switch">
                    <input type="checkbox" checked={settings.reduceMotion} onChange={(e) => updateSettings({ reduceMotion: e.target.checked })} />
                    <span className="switch-track"><span /></span>
                  </label>
                </div>
              </section>

              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>New posts</h2><p>Set the default identity for new crime reports. You can still change it on each post.</p></div></div>
                <div className="seg settings-seg identity-default">
                  <button type="button" className={settings.defaultIdentity === "anonymous" ? "on" : ""} onClick={() => updateSettings({ defaultIdentity: "anonymous" })}>
                    <Icon name="shield" size={15} />
                    Anonymous
                  </button>
                  <button type="button" className={settings.defaultIdentity === "public" ? "on" : ""} onClick={() => updateSettings({ defaultIdentity: "public" })}>
                    <Icon name="user" size={15} />
                    Show my profile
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

              <section className="card settings-card">
                <div className="settings-card-head"><div><h2>About SafeVoice</h2><p>Version 1.0.0 · Anonymous crime reporting for your community.</p></div></div>
                <div className="about-settings">
                  <div><span>Privacy</span><strong>Anonymous by default</strong></div>
                  <div><span>Storage</span><strong>Encrypted at rest</strong></div>
                  <div><span>Admin access</span><strong>Permanently logged</strong></div>
                </div>
                <div className="settings-actions about-actions">
                  <Link to="/my-reports" className="btn btn-outline btn-sm">My reports</Link>
                  <button type="button" className="btn btn-outline btn-sm" onClick={resetPreferences}>Reset app preferences</button>
                </div>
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
                <Link to={`/u/${user.id}`} className="btn btn-outline btn-sm">View public profile</Link>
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
