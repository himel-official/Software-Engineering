import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Badge from "../components/Badge";
import Attachments from "../components/Attachments";
import Icon from "../components/Icon";
import { useUnread } from "../UnreadContext";
import { ACCEPT, MAX_FILE_MB, fmtSize, fmtClock, fmtDay, fmtListTime } from "../utils";

const AVATARS = [
  { bg: "#dff1ed", fg: "#0b5a56" },
  { bg: "#e9e5ff", fg: "#4c3bbd" },
  { bg: "#fdeccb", fg: "#8a5a00" },
  { bg: "#dbeafe", fg: "#1d4ed8" },
  { bg: "#fce7f3", fg: "#9d174d" },
];

function avatarColors(name = "") {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % AVATARS.length;
  return AVATARS[h];
}

export default function Messages() {
  const { refresh: refreshUnread } = useUnread();
  const [threads, setThreads] = useState([]);
  const [active, setActive] = useState(null);
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]); // at most one attachment per message
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const lastId = useRef(0);
  const bottom = useRef(null);
  const fileRef = useRef(null);

  const loadThreads = useCallback(() => api("/chats").then((d) => setThreads(d.threads)).catch(() => {}), []);

  // Chat list: refresh every 8 seconds
  useEffect(() => {
    loadThreads();
    const t = setInterval(loadThreads, 8000);
    return () => clearInterval(t);
  }, [loadThreads]);

  // Fetch only messages newer than the last one we have. Opening a chat marks its messages as read.
  const loadMessages = useCallback(async () => {
    if (!active) return;
    try {
      const d = await api(`/chats/${active}?after=${lastId.current}`);
      setThread(d.thread);
      if (d.messages.length) {
        lastId.current = d.messages[d.messages.length - 1].id;
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...d.messages.filter((m) => !seen.has(m.id))];
        });
        refreshUnread(); // the counter on the Messages button goes down
        loadThreads();
      }
    } catch { /* ignore, will retry */ }
  }, [active, refreshUnread, loadThreads]);

  // Open chat: refresh every 3 seconds
  useEffect(() => {
    if (!active) return;
    lastId.current = 0;
    setMessages([]);
    setThread(null);
    setFiles([]);
    setError("");
    loadMessages();
    const t = setInterval(loadMessages, 3000);
    return () => clearInterval(t);
  }, [active, loadMessages]);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  const unreadTotal = threads.reduce((n, t) => n + (t.unread || 0), 0);
  const shownThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((t) => {
      if (filter === "unread" && !t.unread) return false;
      if (!q) return true;
      return [t.title, t.subtitle, t.lastMessage].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [threads, query, filter]);

  function chooseFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`"${f.name}" is bigger than ${MAX_FILE_MB} MB.`);
      return;
    }
    setError("");
    setFiles([f]);
  }

  async function send(e) {
    e.preventDefault();
    if (!text.trim() && files.length === 0) return;
    setError("");
    const data = new FormData();
    data.append("message", text);
    if (files[0]) data.append("file", files[0]);
    setSending(true);
    try {
      await api(`/chats/${active}/messages`, { method: "POST", body: data });
      setText("");
      setFiles([]);
      loadMessages();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const activeThread = threads.find((t) => t.id === active);
  const headerTitle = thread?.title || activeThread?.title || "";
  const colors = avatarColors(headerTitle);

  return (
    <div className="page wide messages-page">
      <div className="page-head messages-head">
        <div>
          <h1>Messages</h1>
          <p>Investigators start the conversation. You decide how much to share.</p>
        </div>
        <div className="messages-head-meta">
          <span><strong>{threads.length}</strong> conversation{threads.length === 1 ? "" : "s"}</span>
          {unreadTotal > 0 && <span className="messages-head-unread">{unreadTotal} unread</span>}
        </div>
      </div>

      <div className={"messages-layout" + (active ? " has-active" : "")}>
        <aside className="conversations card">
          <div className="conversations-head">
            <h2>Conversations</h2>
            <span className="conversation-total">{threads.length}</span>
          </div>

          <div className="conversation-tools">
            <label className="conversation-search">
              <Icon name="search" size={17} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
              {query && (
                <button type="button" className="search-clear" onClick={() => setQuery("")} aria-label="Clear search">
                  <Icon name="x" size={14} />
                </button>
              )}
            </label>
            <div className="conversation-filter" role="tablist" aria-label="Filter conversations">
              <button type="button" role="tab" aria-selected={filter === "all"} className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
                All <span>{threads.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={filter === "unread"} className={filter === "unread" ? "on" : ""} onClick={() => setFilter("unread")}>
                Unread {unreadTotal > 0 && <span className="filter-unread">{unreadTotal}</span>}
              </button>
            </div>
          </div>

          <div className="conversation-list">
            {threads.length === 0 && (
              <div className="conversation-empty">
                <span><Icon name="message" size={24} /></span>
                <strong>No conversations yet</strong>
                <p>When a verified investigator contacts you, the chat appears here.</p>
              </div>
            )}

            {threads.length > 0 && shownThreads.length === 0 && (
              <div className="conversation-empty">
                <span><Icon name="search" size={23} /></span>
                <strong>No matching conversations</strong>
                <p>Try another search or switch back to All.</p>
              </div>
            )}

            {shownThreads.map((t) => {
              const c = avatarColors(t.title);
              return (
                <button
                  type="button"
                  key={t.id}
                  className={"conversation" + (active === t.id ? " active" : "") + (t.unread > 0 ? " unread" : "")}
                  onClick={() => setActive(t.id)}
                >
                  <span className="conversation-avatar" style={{ background: c.bg, color: c.fg }}>
                    {(t.title || "?").charAt(0).toUpperCase()}
                  </span>
                  <span className="conversation-body">
                    <span className="conversation-top">
                      <strong>{t.title}</strong>
                      <span className="conversation-time">{t.lastAt ? fmtListTime(t.lastAt) : ""}</span>
                    </span>
                    {t.status && (
                      <span className="conversation-badges">
                        <Badge status={t.status} jobType={t.jobType} />
                      </span>
                    )}
                    <span className="conversation-sub">{t.subtitle}</span>
                    <span className="conversation-preview">{t.lastMessage || "No messages yet"}</span>
                  </span>
                  {t.unread > 0 && <span className="conversation-count">{t.unread}</span>}
                </button>
              );
            })}
          </div>
        </aside>

        <section className="chat-window card">
          {!active && (
            <div className="chat-empty">
              <span className="chat-empty-icon"><Icon name="message" size={27} /></span>
              <strong>Select a conversation</strong>
              <p className="muted">Open a chat to read messages from investigators. Your real identity is never shown here.</p>
            </div>
          )}

          {active && (
            <>
              <div className="chat-head">
                <button type="button" className="chat-back" onClick={() => setActive(null)} aria-label="Back to conversations">
                  <Icon name="arrowLeft" size={20} />
                </button>
                <span className="chat-avatar" style={{ background: colors.bg, color: colors.fg }}>
                  {(headerTitle || "?").charAt(0).toUpperCase()}
                </span>
                <div className="chat-head-text">
                  <div className="chat-name-row">
                    {thread?.username ? (
                      <Link to={`/investigators/${thread.investigatorId}`} className="chat-name">{thread.title}</Link>
                    ) : (
                      <strong className="chat-name">{headerTitle || "Conversation"}</strong>
                    )}
                    {thread?.status && <Badge status={thread.status} jobType={thread.jobType} />}
                  </div>
                  <div className="muted small-text">
                    {thread?.subtitle}
                    {thread?.username ? " · Click the name to see their profile" : ""}
                  </div>
                </div>
                <div className="chat-head-actions">
                  {thread?.username ? (
                    <Link to={`/investigators/${thread.investigatorId}`} className="btn btn-outline btn-sm chat-profile-btn">
                      View profile
                      <Icon name="chevronRight" size={15} />
                    </Link>
                  ) : (
                    <span className="anonymous-pill"><Icon name="eye" size={14} /> Anonymous reporter</span>
                  )}
                </div>
              </div>

              <div className="chat-encrypted">
                <Icon name="lock" size={15} />
                <span>
                  Encrypted at rest. Messages cannot be edited or deleted.{" "}
                  {thread?.username ? "Your real identity is not shown in this chat." : "The reporter's real identity stays hidden — do not ask for identifying details."}
                </span>
              </div>

              <div className="messages">
                {messages.map((m, i) => {
                  const newDay = i === 0 || new Date(messages[i - 1].createdAt).toDateString() !== new Date(m.createdAt).toDateString();
                  return (
                    <Fragment key={m.id}>
                      {newDay && <div className="chat-day">{fmtDay(m.createdAt)}</div>}
                      <div className={"bubble " + (m.mine ? "mine" : "theirs")}>
                        {m.text && <div className="bubble-text">{m.text}</div>}
                        <Attachments files={m.file ? [m.file] : []} urlFor={(f) => `/api/chats/${active}/files/${f.id}`} />
                        <small>{fmtClock(m.createdAt)}</small>
                      </div>
                    </Fragment>
                  );
                })}
                {messages.length === 0 && !error && <p className="muted empty-chat">No messages in this conversation yet.</p>}
                <div ref={bottom} />
              </div>

              {error && <p className="form-error chat-error" role="alert">{error}</p>}

              <form onSubmit={send} className="chat-compose">
                {files[0] && (
                  <div className="composer-file">
                    <span className="composer-file-icon"><Icon name="file" size={17} /></span>
                    <span className="composer-file-name">{files[0].name}</span>
                    <small>{fmtSize(files[0].size)}</small>
                    <button type="button" onClick={() => setFiles([])} aria-label="Remove attachment"><Icon name="x" size={14} /></button>
                  </div>
                )}
                <div className="composer-bar">
                  <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={chooseFile} />
                  <button type="button" className="composer-attach" title="Attach a file" aria-label="Attach a file" onClick={() => fileRef.current?.click()} disabled={sending}>
                    <Icon name="paperclip" size={19} />
                  </button>
                  <textarea
                    rows={1}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    maxLength={2000}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <button className="btn btn-primary composer-send" disabled={sending}>
                    <Icon name="send" size={17} />
                    {sending ? "Sending..." : "Send"}
                  </button>
                </div>
                <div className="composer-hint">Enter to send · Shift+Enter for a new line</div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
