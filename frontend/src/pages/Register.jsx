import { useEffect, useRef, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../AuthContext";
import AuthShell from "../components/AuthShell";
import Icon from "../components/Icon";
import { fmtSize } from "../utils";

const EMPTY = {
  username: "", email: "", password: "", nid: "",
  fullName: "", jobType: "police", organization: "", jobTitle: "", workIdNumber: "", about: "",
};

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cleanNid = (s) => String(s || "").replace(/[\s-]/g, "");
const ACCEPTED = ["image/jpeg", "image/png", "application/pdf"];

export default function Register() {
  const { registerUser, registerInvestigator } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mode = params.get("role") === "investigator" ? "investigator" : "citizen";

  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  useEffect(() => { setError(""); setFileError(""); }, [mode]);

  function switchMode(next) {
    setError("");
    setFileError("");
    setParams(next === "investigator" ? { role: "investigator" } : {});
  }

  function accountProblem() {
    if (!USERNAME_RE.test(form.username.trim())) return "Username must be 3–20 letters, numbers or underscores.";
    if (/^admin/i.test(form.username.trim())) return "That username is reserved.";
    if (!EMAIL_RE.test(form.email.trim()) || form.email.length > 120) return "Please enter a valid email.";
    if (form.password.length < 10) return "Password must be at least 10 characters.";
    if (form.password.length > 72) return "Password is too long (max 72 characters).";
    if (!/^\d{8,20}$/.test(cleanNid(form.nid))) return "Please enter a valid NID number (8–20 digits).";
    return "";
  }

  function chooseFile(f) {
    setFileError("");
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) {
      setFileError("Your ID card must be a JPG, PNG or PDF file.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setFileError("ID card file must be under 5 MB.");
      return;
    }
    setFile(f);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    chooseFile(e.dataTransfer.files?.[0]);
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    const problem = accountProblem();
    if (problem) return setError(problem);

    if (mode === "investigator") {
      if (!form.fullName.trim() || form.fullName.trim().length < 3) return setError("Please enter your full name.");
      if (!form.organization.trim() || form.organization.trim().length < 2) return setError("Please enter your organization.");
      if (!form.jobTitle.trim() || form.jobTitle.trim().length < 2) return setError("Please enter your job title or rank.");
      if (!file) {
        setFileError("Please upload your ID card so an admin can verify you.");
        return setError("Please upload your ID card.");
      }
      const data = new FormData();
      Object.entries(form).forEach(([k, value]) => data.append(k, value));
      data.append("idCard", file);
      setBusy(true);
      try {
        await registerInvestigator(data);
        navigate("/");
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await registerUser({
        username: form.username,
        email: form.email,
        password: form.password,
        nid: form.nid,
      });
      navigate("/report");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell variant={mode === "investigator" ? "investigator" : "register"}>
      <div className="auth-card-head">
        <h1>{mode === "investigator" ? "Investigator registration" : "Create an account"}</h1>
        <p>Already registered? <Link to="/login">Login</Link></p>
      </div>

      <div className="auth-tabs" role="tablist" aria-label="Account type">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "citizen"}
          className={mode === "citizen" ? "on" : ""}
          onClick={() => switchMode("citizen")}
        >
          Citizen
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "investigator"}
          className={mode === "investigator" ? "on" : ""}
          onClick={() => switchMode("investigator")}
        >
          Police / Journalist
        </button>
      </div>

      <form onSubmit={submit} className="auth-form" noValidate>
        {error && <p className="form-error" role="alert">{error}</p>}

        {/* remounts on tab change so each mode's fields fade in */}
        <div className="auth-tab-panel" key={mode}>
          {mode === "citizen" ? (
          <>
            <label>
              Username
              <input
                name="username"
                value={form.username}
                onChange={set}
                placeholder="Choose a username"
                autoComplete="username"
                maxLength={20}
                required
              />
              <small>Shown only to you and admins, never on reports.</small>
            </label>

            <label>
              Email
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={set}
                placeholder="you@example.com"
                autoComplete="email"
                maxLength={120}
                required
              />
            </label>

            <label>
              Password
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={set}
                placeholder="At least 10 characters"
                autoComplete="new-password"
                minLength={10}
                maxLength={72}
                required
              />
              <small>Use at least 10 characters.</small>
            </label>

            <label>
              National ID (NID) number
              <span className="input-with-icon">
                <Icon name="idCard" size={18} />
                <input
                  name="nid"
                  value={form.nid}
                  onChange={set}
                  placeholder="8–20 digits"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={20}
                  required
                />
              </span>
            </label>

            <div className="auth-privacy-note">
              <Icon name="lock" size={18} />
              <span>
                Your NID is encrypted and only used for one-account-per-person checks. While SafeVoice is open, your approximate
                location is shared for nearby alerts and can be seen by administrators; every admin look is logged.
              </span>
            </div>

            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {busy ? "Creating account..." : "Create account"}
            </button>

            <p className="auth-alt">
              Are you a police officer or journalist?{" "}
              <button type="button" className="linklike" onClick={() => switchMode("investigator")}>
                Register as an investigator
              </button>
            </p>
          </>
        ) : (
          <>
            <h3 className="form-section-title">Your account</h3>

            <div className="form-grid">
              <label>
                Username
                <input
                  name="username"
                  value={form.username}
                  onChange={set}
                  placeholder="Choose a username"
                  autoComplete="username"
                  maxLength={20}
                  required
                />
              </label>

              <label>
                Email
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={set}
                  placeholder="you@example.com"
                  autoComplete="email"
                  maxLength={120}
                  required
                />
              </label>

              <label>
                Password
                <input
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={set}
                  placeholder="At least 10 characters"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  required
                />
              </label>

              <label>
                National ID (NID) number
                <span className="input-with-icon">
                  <Icon name="idCard" size={18} />
                  <input
                    name="nid"
                    value={form.nid}
                    onChange={set}
                    placeholder="8–20 digits"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={20}
                    required
                  />
                </span>
              </label>
            </div>

            <div className="form-divider" />

            <div className="form-section-head">
              <h3 className="form-section-title">Your work</h3>
              <p>Shown on your public investigator profile, together with your verification status.</p>
            </div>

            <div className="form-grid">
              <label>
                Full name
                <input name="fullName" value={form.fullName} onChange={set} placeholder="Your full name" required />
              </label>

              <label>
                I am a
                <div className="seg dark-seg form-seg">
                  <button type="button" className={form.jobType === "police" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, jobType: "police" }))}>
                    Police officer
                  </button>
                  <button type="button" className={form.jobType === "journalist" ? "on" : ""} onClick={() => setForm((f) => ({ ...f, jobType: "journalist" }))}>
                    Journalist
                  </button>
                </div>
              </label>

              <label>
                Organization
                <input name="organization" value={form.organization} onChange={set} placeholder="Police station / unit, or news outlet" required />
              </label>

              <label>
                Job title / rank
                <input name="jobTitle" value={form.jobTitle} onChange={set} placeholder="Your title or rank" required />
              </label>
            </div>

            <label>
              Work ID / badge / press card number (optional)
              <input name="workIdNumber" value={form.workIdNumber} onChange={set} placeholder="Optional" maxLength={60} />
            </label>

            <label>
              Anything else we should know? (optional)
              <textarea
                name="about"
                rows={3}
                maxLength={500}
                value={form.about}
                onChange={set}
                placeholder="For example, which area or unit you work in"
              />
              <small className="char-count">{form.about.length} / 500</small>
            </label>

            <div className="form-divider" />

            <div className="form-section-head">
              <h3 className="form-section-title">ID card</h3>
              <p>Required so an administrator can verify you.</p>
            </div>

            <div
              className={"file-drop" + (dragging ? " dragging" : "") + (file ? " has-file" : "")}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }}
            >
              <input
                ref={fileRef}
                id="idCard"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => chooseFile(e.target.files?.[0])}
              />
              {file ? (
                <>
                  <span className="upload-circle"><Icon name="file" size={19} /></span>
                  <strong>{file.name}</strong>
                  <span className="file-size">{fmtSize(file.size)} · ready to upload</span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={(e) => { e.stopPropagation(); setFile(null); setFileError(""); }}
                  >
                    Remove file
                  </button>
                </>
              ) : (
                <>
                  <span className="upload-circle"><Icon name="upload" size={19} /></span>
                  <strong>Upload a photo or scan of your ID card</strong>
                  <span>JPG, PNG or PDF, max 5 MB</span>
                  <button type="button" className="btn btn-outline btn-sm" onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}>
                    Choose file
                  </button>
                </>
              )}
            </div>
            {fileError && <p className="form-error">{fileError}</p>}

            <div className="auth-privacy-note">
              <Icon name="lock" size={18} />
              <span>
                Your NID and ID card are stored encrypted and can only be viewed by administrators. While SafeVoice is open, your
                approximate location is shared for nearby alerts; every admin look is logged.
              </span>
            </div>

            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
              <Icon name="shieldCheck" size={18} />
              {busy ? "Submitting..." : "Submit for verification"}
            </button>

            <p className="auth-alt">
              <button type="button" className="linklike" onClick={() => switchMode("citizen")}>
                Register as a general user instead
              </button>
            </p>
          </>
        )}
        </div>
      </form>
    </AuthShell>
  );
}
