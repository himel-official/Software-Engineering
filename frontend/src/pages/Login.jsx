import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../AuthContext";
import AuthShell from "../components/AuthShell";
import Icon from "../components/Icon";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError("Please enter your username or email, and your password.");
      return;
    }
    setBusy(true);
    try {
      const u = await login(identifier, password);
      navigate(u.role === "admin" ? "/admin" : "/");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell variant="login">
      <div className="auth-card-head">
        <h1>Login</h1>
        <p>No account? <Link to="/register">Register</Link></p>
      </div>

      <form onSubmit={submit} className="auth-form" noValidate>
        {error && <p className="form-error" role="alert">{error}</p>}

        <label>
          Username or email
          <input
            type="text"
            name="identifier"
            placeholder="Username or email"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            name="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        <p className="auth-forgot"><Link to="/forgot-password">Forgot password?</Link></p>

        <button className="btn btn-primary btn-block btn-lg" disabled={busy}>
          {busy ? "Logging in..." : "Login"}
        </button>

        <div className="auth-note">
          <Icon name="key" size={19} />
          <span>Administrators sign in here too and go straight to the admin dashboard.</span>
        </div>

        <p className="auth-alt">
          Are you a police officer or journalist?{" "}
          <Link to="/register?role=investigator">Register as an investigator</Link>
        </p>
      </form>
    </AuthShell>
  );
}
