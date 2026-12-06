import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { api } from "../api";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { user, refreshUser } = useAuth();
  const [status, setStatus] = useState("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setError("This verification link is invalid or incomplete.");
      return;
    }
    api("/auth/verify-email", { method: "POST", body: { token } })
      .then(async () => {
        setStatus("done");
        if (user) await refreshUser();
      })
      .catch((e) => {
        setStatus("error");
        setError(e.message);
      });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="auth-simple-page">
      <div className="auth-simple-card card">
        {status === "checking" && (
          <>
            <span className="auth-simple-icon"><Icon name="clock" size={25} /></span>
            <h1>Verifying your email</h1>
            <p className="muted">Just a moment...</p>
          </>
        )}
        {status === "done" && (
          <>
            <span className="auth-simple-icon success"><Icon name="check" size={26} /></span>
            <h1>Email verified</h1>
            <p className="muted">Your email address is now verified. You can keep using SafeVoice normally.</p>
            {user ? <Link to="/settings" className="btn btn-primary btn-block btn-lg">Open settings</Link> : <Link to="/login" className="btn btn-primary btn-block btn-lg">Go to login</Link>}
          </>
        )}
        {status === "error" && (
          <>
            <span className="auth-simple-icon error"><Icon name="alertTriangle" size={25} /></span>
            <h1>Verification failed</h1>
            <p className="form-error" role="alert">{error}</p>
            <p className="muted">The link may have expired. Open Settings → Security and request a new verification email.</p>
            <Link to={user ? "/settings" : "/login"} className="btn btn-outline btn-block">Continue</Link>
          </>
        )}
      </div>
    </div>
  );
}
