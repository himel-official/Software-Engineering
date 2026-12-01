import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { api } from "../api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [devUrl, setDevUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    setDevUrl("");
    setBusy(true);
    try {
      const d = await api("/auth/forgot-password", { method: "POST", body: { email } });
      setMessage(d.message || "If an account uses that email, a reset link has been sent.");
      if (d.devResetUrl) setDevUrl(d.devResetUrl);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-simple-page">
      <div className="auth-simple-card card">
        <span className="auth-simple-icon"><Icon name="key" size={25} /></span>
        <h1>Forgot password?</h1>
        <p className="muted">Enter the email you use for SafeVoice. We will send you a link to choose a new password.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && (
          <div className="auth-simple-message">
            <Icon name="message" size={18} />
            <span>{message}</span>
            {devUrl && (
              <a href={devUrl} className="dev-link">Open reset link (development)</a>
            )}
          </div>
        )}
        <form onSubmit={submit} className="auth-form">
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required />
          </label>
          <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? "Sending..." : "Send reset link"}</button>
        </form>
        <p className="auth-alt"><Link to="/login">Back to login</Link></p>
      </div>
    </div>
  );
}
