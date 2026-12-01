import { NavLink } from "react-router-dom";
import Icon from "./Icon";

const ITEMS = [
  { to: "/admin", label: "Dashboard", icon: "grid", end: true },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/admin/reports", label: "Reports", icon: "flag" },
  { to: "/admin/chats", label: "Chats", icon: "message" },
  { to: "/admin/logs", label: "Audit log", icon: "list" },
];

export default function AdminNav() {
  return (
    <aside className="admin-sidebar">
      <p className="admin-label">Admin</p>
      <nav className="admin-nav">
        {ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end}>
            <Icon name={item.icon} size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
