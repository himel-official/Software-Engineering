import AdminNav from "./AdminNav";

export default function AdminLayout({ title, subtitle, head, children }) {
  return (
    <div className="page wide admin-page">
      <div className="admin-layout">
        <AdminNav />
        <main className="admin-content">
          {head || (
            <div className="page-head admin-head">
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
