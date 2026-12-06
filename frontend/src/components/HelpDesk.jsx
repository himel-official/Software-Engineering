import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { api } from "../api";

const GREETING =
  "Hi! I'm the SafeVoice help desk. Ask me how to report a crime, use the full map, find nearby alerts, message an investigator, or manage your account and privacy.";

const QUICK = [
  "How do I report anonymously?",
  "How does the full map work?",
  "How do I get nearby alerts?",
  "How do I contact an investigator?",
];

const cleanText = (text) =>
  String(text || "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "");

export default function HelpDesk({ open, onClose }) {
  const [messages, setMessages] = useState([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("");
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, busy, open]);

  async function send(text) {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    const history = [...messages, { role: "user", content }];
    setMessages(history);
    setInput("");
    setBusy(true);
    try {
      const data = await api("/help/chat", {
        method: "POST",
        body: { messages: history.slice(-12) },
      });
      setMode(data.mode || "");
      setMessages((m) => [...m, { role: "assistant", content: data.reply }]);
    } catch (e) {
      setMessages((m) => [...m, { role: "assistant", content: e.message, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <>
      <div className="help-scrim" onClick={onClose} />
      <aside className="help-desk" role="dialog" aria-modal="true" aria-label="SafeVoice help desk">
        <header className="help-head">
          <span className="help-bot-avatar"><Icon name="help" size={20} /></span>
          <div className="help-head-text">
            <strong>
              Help desk
              {mode && <span className={"help-mode " + mode}>{mode === "ai" ? "AI" : "Guide"}</span>}
            </strong>
            <span>{mode === "guide" ? "Quick guide mode" : "Ask about reporting, map, alerts & privacy"}</span>
          </div>
          <button type="button" className="help-close" onClick={onClose} aria-label="Close help desk" title="Close">
            <Icon name="x" size={16} />
          </button>
        </header>

        <div className="help-messages" ref={listRef}>
          {messages.map((m, i) => (
            <div key={i} className={"help-msg " + m.role + (m.error ? " error" : "")}>
              {m.role === "assistant" && (
                <span className="help-msg-avatar"><Icon name="shield" size={13} /></span>
              )}
              <p>{cleanText(m.content)}</p>
            </div>
          ))}
          {busy && (
            <div className="help-typing" aria-label="Help desk is typing">
              <span /><span /><span />
            </div>
          )}
        </div>

        {messages.length === 1 && (
          <div className="help-quick">
            {QUICK.map((q) => (
              <button key={q} type="button" onClick={() => send(q)}>
                {q}
              </button>
            ))}
          </div>
        )}

        <form
          className="help-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask the help desk…"
            maxLength={500}
            aria-label="Your question"
          />
          <button type="submit" disabled={!input.trim() || busy} aria-label="Send question" title="Send">
            <Icon name="send" size={17} />
          </button>
        </form>
        <p className="help-disclaimer">
          AI replies come from a third-party service. Don't share personal details. For emergencies call 999.
        </p>
      </aside>
    </>
  );
}
