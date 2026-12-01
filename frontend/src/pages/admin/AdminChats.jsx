import { useEffect, useState } from "react";
import AdminLayout from "../../components/AdminLayout";
import Attachments from "../../components/Attachments";
import Icon from "../../components/Icon";
import { api } from "../../api";
import { fmtClock, fmtDay } from "../../utils";

export default function AdminChats() {
  const [threads, setThreads] = useState(null);
  const [open, setOpen] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => { api("/admin/chats").then((d) => setThreads(d.threads)).catch((e) => setError(e.message)); }, []);

  async function view(id) {
    setError("");
    try {
      setOpen(await api(`/admin/chats/${id}`)); // reading a chat is written to the audit log
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <AdminLayout title="Chats">
      <div className="admin-warning">
        <Icon name="eye" size={18} />
        <span>Read-only. Opening a chat is written to the permanent audit log.</span>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="admin-chats-layout">
        <aside className="conversations card admin-conversations">
          {!threads && <p className="muted">Loading...</p>}
          {threads?.length === 0 && <p className="muted">No chats yet.</p>}
          {threads?.map((t) => (
            <button
              type="button"
              key={t.id}
              className={"conversation admin-conversation" + (open?.thread.id === t.id ? " active" : "")}
              onClick={() => view(t.id)}
            >
              <span className="admin-conversation-title">#{t.id} {t.investigator} ↔ {t.reporter}</span>
              <span className="admin-conversation-sub">Report #{t.report_id} ({t.typeLabel}) · {t.messages} messages</span>
            </button>
          ))}
        </aside>

        <section className="chat-window card admin-chat-window">
          {!open && (
            <div className="chat-empty">
              <span className="chat-empty-icon"><Icon name="message" size={26} /></span>
              <strong>Select a chat</strong>
              <p className="muted">The conversation is read-only and every opening is logged.</p>
            </div>
          )}
          {open && (
            <>
              <div className="admin-chat-head">
                <h2>Chat #{open.thread.id} <span>{open.thread.investigator} ↔ {open.thread.reporter}</span></h2>
              </div>
              <div className="admin-chat-messages">
                {open.messages.map((m, i) => {
                  const newDay = i === 0 || new Date(open.messages[i - 1].createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  return (
                    <div key={m.id} className="admin-chat-msg">
                      {newDay && <div className="chat-day">{fmtDay(m.createdAt)}</div>}
                      <div className="admin-chat-meta">
                        <strong>{m.from}</strong>
                        <span>{fmtClock(m.createdAt)}</span>
                      </div>
                      {m.text && <p>{m.text}</p>}
                      <Attachments files={m.file ? [m.file] : []} inline={false} urlFor={(f) => `/api/admin/chats/${open.thread.id}/files/${f.id}`} />
                    </div>
                  );
                })}
                {open.messages.length === 0 && <p className="muted">No messages in this chat.</p>}
              </div>
            </>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
