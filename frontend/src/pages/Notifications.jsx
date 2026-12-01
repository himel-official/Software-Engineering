import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { useMeta } from "../MetaContext";
import { useNotifications } from "../NotificationContext";
import { fmtWhen, timeAgo, fmtKm } from "../utils";

// "A crime happened near you" alerts
export default function Notifications() {
  const meta = useMeta();
  const { items, unread, markRead, refresh } = useNotifications();
  const [perm, setPerm] = useState(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  const [geo, setGeo] = useState("unknown"); // granted | denied | prompt | unknown

  useEffect(() => {
    refresh();
    navigator.permissions?.query({ name: "geolocation" }).then((s) => {
      setGeo(s.state);
      s.onchange = () => setGeo(s.state);
    }).catch(() => {});
  }, [refresh]);

  async function enableBrowser() {
    setPerm(await Notification.requestPermission());
  }

  const colorOf = (key) => meta?.crimeTypes.find((t) => t.key === key)?.color || "#EF4444";

  return (
    <div className="page wide notifications-page">
      <div className="page-head row between">
        <div>
          <h1><Icon name="bell" size={30} /> Crime alerts near you</h1>
          <p>You are alerted when a crime is reported within {fmtKm(5).replace(".0 ", " ")} of your last known location. Your location updates while SafeVoice is open in your browser.</p>
        </div>
        {unread > 0 && <button className="btn btn-outline" onClick={() => markRead({ all: true })}>Mark all as read</button>}
      </div>

      {geo === "denied" && (
        <p className="note warn">Location is blocked for this site, so SafeVoice cannot tell when a crime happens near you. Allow location access in your browser settings.</p>
      )}
      {perm === "default" && (
        <div className="note row between notifications-perm">
          <span>Want a pop-up when a new alert arrives (while SafeVoice is open in a tab)?</span>
          <button className="btn btn-primary btn-sm" onClick={enableBrowser}>Turn on pop-ups</button>
        </div>
      )}
      {perm === "denied" && <p className="muted small-text">Pop-up notifications are blocked in your browser. Alerts still appear here and on the bell button.</p>}

      {items.length === 0 && (
        <div className="card empty">
          <strong>No alerts yet</strong>
          <p className="muted">When a crime is reported near you, it will show up here.</p>
        </div>
      )}

      <div className="alerts">
        {items.map((n) => (
          <article key={n.id} className={"alert card" + (n.read ? "" : " unread-alert")}>
            <div className="alert-head">
              <strong>
                <span className="crime-dot" style={{ background: colorOf(n.type) }} />
                {n.typeLabel} reported {fmtKm(n.distanceKm)} from you
              </strong>
              <span className="muted small-text">{timeAgo(n.createdAt)}</span>
            </div>
            <div className="muted small-text">Happened {fmtWhen(n.occurredAt)}</div>
            <div className="alert-actions">
              <Link className="btn btn-outline btn-sm" to={`/?report=${n.reportId}`} onClick={() => !n.read && markRead({ ids: [n.id] })}>
                <Icon name="mapPin" size={16} />
                View on map
              </Link>
              {!n.read && <button className="btn btn-outline btn-sm" onClick={() => markRead({ ids: [n.id] })}>Mark as read</button>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
