import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import { api } from "../api";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [pw, setPw] = useState({ next: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!token) return setError("This reset link is invalid or incomplete.");
    if (pw.next.length < 10) return setError("New password must be at least 10 characters.");
    if (pw.next !== pw.confirm) return setError("New password and confirmation do not match.");
    setBusy(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: { token, newPassword: pw.next } });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-simple-page">
      <div className="auth-simple-card card">
        {done ? (
          <>
            <span className="auth-simple-icon success"><Icon name="check" size={26} /></span>
            <h1>Password changed</h1>
            <p className="muted">Your password has been reset and all devices have been signed out. You can now log in.</p>
            <Link to="/login" className="btn btn-primary btn-block btn-lg">Go to login</Link>
          </>
        ) : (
          <>
            <span className="auth-simple-icon"><Icon name="lock" size={25} /></span>
            <h1>Choose a new password</h1>
            <p className="muted">Use at least 10 characters. All devices will be signed out after the change.</p>
            {!token && <p className="form-error" role="alert">This reset link is invalid or incomplete.</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <form onSubmit={submit} className="auth-form">
              <label>
                New password
                <input type={show ? "text" : "password"} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" />
              </label>
              <label>
                Confirm new password
                <input type={show ? "text" : "password"} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" />
              </label>
              <label className="settings-check">
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
                Show passwords
              </label>
              <button className="btn btn-primary btn-block btn-lg" disabled={busy || !token}>
                {busy ? "Changing..." : "Change password"}
              </button>
            </form>
            <p className="auth-alt"><Link to="/login">Back to login</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
