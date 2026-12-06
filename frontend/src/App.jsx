import { useEffect, useState } from "react";
import { Routes, Route, Link, NavLink, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";
import Home from "./pages/Home";
import MapPage from "./pages/MapPage";
import InvestigatorProfile from "./pages/InvestigatorProfile";
import { useUnread } from "./UnreadContext";
import { useNotifications } from "./NotificationContext";
import LocationTracker from "./components/LocationTracker";
import Notifications from "./pages/Notifications";
import UserProfile from "./pages/UserProfile";
import ProfileSettings from "./pages/ProfileSettings";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import VerifyEmail from "./pages/VerifyEmail";
import Register from "./pages/Register";
import RegisterInvestigator from "./pages/RegisterInvestigator";
import ReportCrime from "./pages/ReportCrime";
import MyReports from "./pages/MyReports";
import Messages from "./pages/Messages";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminUserDetail from "./pages/admin/AdminUserDetail";
import AdminReports from "./pages/admin/AdminReports";
import AdminLogs from "./pages/admin/AdminLogs";
import AdminChats from "./pages/admin/AdminChats";
import Icon from "./components/Icon";
import HelpDesk from "./components/HelpDesk";

// Only lets the right roles in; everyone else is sent to the login page
function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="page">Loading...</p>;
  if (!user) return <Navigate to="/login" />;
  if (!roles.includes(user.role)) return <Navigate to="/" />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { count: unread } = useUnread();
  const { unread: alerts } = useNotifications();
  const { pathname } = useLocation();
  const canReport = user?.role === "user" || user?.role === "investigator";
  const hideFooter = pathname.startsWith("/admin") || pathname === "/map";
  const [helpOpen, setHelpOpen] = useState(false);

  // Browser tab title shows how many unread messages + crime alerts there are
  useEffect(() => {
    const n = unread + alerts;
    document.title = n > 0 ? `(${n}) SafeVoice` : "SafeVoice - report and see crime in your area";
  }, [unread, alerts]);

  return (
    <>
      <LocationTracker />
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark"><Icon name="logo" size={24} /></span>
            <span>SafeVoice</span>
          </Link>

          <nav className="main-nav" aria-label="Main navigation">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/map">Full map</NavLink>
            {canReport && (
              <>
                <NavLink to="/report">Report a crime</NavLink>
                <NavLink to="/my-reports">My reports</NavLink>
                <NavLink to="/messages">
                  Messages{unread > 0 && <span className="nav-badge" title={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>}
                </NavLink>
              </>
            )}
            {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
          </nav>

          <div className="header-right">
            <button
              type="button"
              className={"help-desk-btn" + (helpOpen ? " open" : "")}
              onClick={() => setHelpOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={helpOpen}
              aria-label="Open help desk"
              title="Open help desk"
            >
              <Icon name="help" size={18} />
              <span>Help desk</span>
            </button>
            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            {user ? (
              <>
                {canReport && alerts > 0 && (
                  <NavLink to="/notifications" className="bell-link" title="Crime alerts near you" aria-label="Crime alerts near you">
                    <Icon name="bell" size={19} />
                    <span className="nav-badge bell-badge">{alerts > 99 ? "99+" : alerts}</span>
                  </NavLink>
                )}
                <span className="user-chip">
                  <Link to="/profile" className="avatar-sm" aria-label="Profile and settings" title="Profile & settings">
                    {user.avatar ? <img src={user.avatar} alt="" /> : (user.username || "?").charAt(0).toUpperCase()}
                  </Link>
                  <Link to="/profile" className="user-name" title="Profile & settings">{user.username}</Link>
                  {user.role === "admin" && <span className="badge admin">Admin</span>}
                </span>
                <Link to="/settings" className="settings-link" title="Profile settings" aria-label="Profile settings">
                  <Icon name="settings" size={19} />
                </Link>
              </>
            ) : (
              <>
                <NavLink to="/login" className="login-link">Login</NavLink>
                <NavLink to="/register" className="btn btn-primary btn-sm">Register</NavLink>
              </>
            )}
          </div>
        </div>
      </header>

      <HelpDesk open={helpOpen} onClose={() => setHelpOpen(false)} />

      <main className="app-main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/investigators/:id" element={<Protected roles={["user", "investigator", "admin"]}><InvestigatorProfile /></Protected>} />
          <Route path="/profile" element={<Protected roles={["user", "investigator", "admin"]}><UserProfile /></Protected>} />
          <Route path="/u/:id" element={<UserProfile />} />
          <Route path="/settings" element={<Protected roles={["user", "investigator", "admin"]}><ProfileSettings /></Protected>} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/register" element={<Register />} />
          <Route path="/register/investigator" element={<RegisterInvestigator />} />
          <Route path="/report" element={<Protected roles={["user", "investigator"]}><ReportCrime /></Protected>} />
          <Route path="/my-reports" element={<Protected roles={["user", "investigator"]}><MyReports /></Protected>} />
          <Route path="/notifications" element={<Protected roles={["user", "investigator"]}><Notifications /></Protected>} />
          <Route path="/messages" element={<Protected roles={["user", "investigator"]}><Messages /></Protected>} />
          <Route path="/admin" element={<Protected roles={["admin"]}><AdminDashboard /></Protected>} />
          <Route path="/admin/users" element={<Protected roles={["admin"]}><AdminUsers /></Protected>} />
          <Route path="/admin/users/:id" element={<Protected roles={["admin"]}><AdminUserDetail /></Protected>} />
          <Route path="/admin/reports" element={<Protected roles={["admin"]}><AdminReports /></Protected>} />
          <Route path="/admin/chats" element={<Protected roles={["admin"]}><AdminChats /></Protected>} />
          <Route path="/admin/logs" element={<Protected roles={["admin"]}><AdminLogs /></Protected>} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>

      {!hideFooter && (
        <footer className="site-footer">
          <div className="footer-inner">
            <p><Icon name="shield" size={17} /> Anonymous reports never reveal your identity. Public posts show only the profile you choose.</p>
            <p>SafeVoice · Anonymous crime reporting</p>
          </div>
        </footer>
      )}
    </>
  );
}
