import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Badge from "../components/Badge";
import Attachments from "../components/Attachments";
import FilePicker from "../components/FilePicker";
import Icon from "../components/Icon";
import { useUnread } from "../UnreadContext";
import { fmtClock, fmtDay, fmtListTime } from "../utils";

export default function Messages() {
  const { refresh: refreshUnread } = useUnread();
  const [threads, setThreads] = useState([]);
  const [active, setActive] = useState(null);
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [files, setFiles] = useState([]); // at most one attachment per message
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const lastId = useRef(0);
  const bottom = useRef(null);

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

  return (
    <div className="page wide messages-page">
      <div className="page-head">
        <h1>Messages</h1>
        <p>Investigators start the conversation. You decide how much to share.</p>
      </div>

      <div className="messages-layout">
        <aside className="conversations card">
          <h2>Conversations</h2>
          {threads.length === 0 && <p className="muted empty-inline">No conversations yet.</p>}
          {threads.map((t) => (
            <button
              type="button"
              key={t.id}
              className={"conversation" + (active === t.id ? " active" : "")}
              onClick={() => setActive(t.id)}
            >
              <span className="conversation-avatar">{(t.title || "?").charAt(0).toUpperCase()}</span>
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
                <span className={"conversation-preview" + (t.unread > 0 ? " unread" : "")}>{t.lastMessage || "No messages yet"}</span>
                {t.unread > 0 && <span className="conversation-count">{t.unread}</span>}
              </span>
            </button>
          ))}
        </aside>

        <section className="chat-window card">
          {!active && (
            <div className="chat-empty">
              <span className="chat-empty-icon"><Icon name="message" size={26} /></span>
              <strong>Select a conversation</strong>
              <p className="muted">Open a chat to read messages from investigators.</p>
            </div>
          )}

          {active && (
            <>
              <div className="chat-head">
                <span className="chat-avatar">{(thread?.title || activeThread?.title || "?").charAt(0).toUpperCase()}</span>
                <div className="chat-head-text">
                  <div className="chat-name-row">
                    {thread?.username ? (
                      <Link to={`/investigators/${thread.investigatorId}`} className="chat-name">{thread.title}</Link>
                    ) : (
                      <strong className="chat-name">{thread?.title || activeThread?.title}</strong>
                    )}
                    {thread?.status && <Badge status={thread.status} jobType={thread.jobType} />}
                  </div>
                  <div className="muted small-text">
                    {thread?.subtitle}
                    {thread?.username ? " · Click the name to see their profile" : ""}
                  </div>
                </div>
              </div>

              <div className="chat-encrypted">
                <Icon name="lock" size={15} />
                <span>
                  Encrypted at rest. Messages cannot be edited or deleted.{" "}
                  {thread?.username ? "This investigator does not know who you are." : "The reporter stays anonymous — do not ask for identifying details."}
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
                <div className="chat-attach">
                  <FilePicker files={files} onChange={setFiles} max={1} onError={setError} label="Attach" disabled={sending} />
                </div>
                <div className="chat-input-row">
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message..." maxLength={2000} />
                  <button className="btn btn-primary" disabled={sending}>
                    <Icon name="send" size={17} />
                    {sending ? "Sending..." : "Send"}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
