import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CrimeMap from "../components/CrimeMap";
import MapLayers, { useBasemap } from "../components/MapLayers";
import ContactBox from "../components/ContactBox";
import Attachments from "../components/Attachments";
import Badge from "../components/Badge";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { useMeta } from "../MetaContext";
import { useNotifications } from "../NotificationContext";
import { api } from "../api";
import { fmtWhen, timeAgo, distanceKm, fmtKm, shortAddress } from "../utils";

const PERIODS = [
  { key: "all", label: "All time", days: null },
  { key: "30", label: "30 days", days: 30 },
  { key: "7", label: "7 days", days: 7 },
];
const NEAR_KM = 5;
const PAGE = 6;
const fileUrl = (f) => `/api/reports/files/${f.id}`;

export default function Home() {
  const { user } = useAuth();
  const meta = useMeta();
  const { unread: alerts } = useNotifications();
  const [params, setParams] = useSearchParams();
  const [basemap, setBasemap] = useBasemap("detailed");
  const mapRef = useRef(null);
  const canReport = user?.role === "user" || user?.role === "investigator";

  const [reports, setReports] = useState([]);
  const [exact, setExact] = useState(false);
  const [error, setError] = useState("");
  const [me, setMe] = useState(null); // visitor's current location {lat, lng}
  const [meAddress, setMeAddress] = useState("");
  const [geoMsg, setGeoMsg] = useState("");
  const [fly, setFly] = useState(null);
  const [focusId, setFocusId] = useState(null);
  const [hidden, setHidden] = useState(new Set()); // crime types switched off
  const [period, setPeriod] = useState("30");
  const [scope, setScope] = useState("near"); // "all" or "near"
  const [sort, setSort] = useState("new");
  const [shown, setShown] = useState(PAGE);
  const [showAllStats, setShowAllStats] = useState(false);

  // Public posts (reload when login state changes: verified investigators get exact locations)
  useEffect(() => {
    api("/reports/map")
      .then((d) => {
        setReports(d.reports);
        setExact(!!d.exact);
      })
      .catch((e) => setError(e.message));
  }, [user]);

  function locate() {
    if (!navigator.geolocation) {
      setGeoMsg("Your browser does not support location.");
      setScope("all");
      return;
    }
    setGeoMsg("Finding your location...");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        setMe(here);
        setFly([here.lat, here.lng]);
        setGeoMsg("");
        setScope("near");
        setMeAddress("");
        api(`/geo/reverse?lat=${here.lat}&lng=${here.lng}`).then((d) => setMeAddress(shortAddress(d))).catch(() => {});
      },
      () => {
        setGeoMsg("Location is blocked. Allow location access to see what is near you.");
        setScope("all");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
  useEffect(() => { locate(); }, []); // ask for location once when the page opens

  // Coming from an alert ("/?report=12"): jump to that crime on the map
  const wanted = Number(params.get("report")) || null;
  useEffect(() => {
    if (!wanted) return;
    const r = reports.find((x) => x.id === wanted);
    if (!r) return;
    setFocusId(r.id);
    setFly([r.lat, r.lng]);
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setParams({}, { replace: true });
  }, [wanted, reports, setParams]);

  // Add distance from me to every post
  const posts = useMemo(() => reports.map((r) => ({ ...r, dist: me ? distanceKm(me, r) : null })), [reports, me]);

  // ----- statistics list (period + area) -----
  const statPosts = useMemo(() => {
    const days = PERIODS.find((p) => p.key === period)?.days;
    return posts.filter((r) => {
      if (days && Date.now() - new Date(r.occurred_at).getTime() > days * 86400000) return false;
      if (scope === "near" && !(r.dist !== null && r.dist <= NEAR_KM)) return false;
      return true;
    });
  }, [posts, period, scope]);

  const statRows = useMemo(() => {
    if (!meta) return [];
    const counts = {};
    statPosts.forEach((r) => (counts[r.type] = (counts[r.type] || 0) + 1));
    return meta.crimeTypes
      .map((t) => ({ ...t, n: counts[t.key] || 0 }))
      .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [meta, statPosts]);
  const maxN = Math.max(1, ...statRows.map((t) => t.n));
  const shownStatRows = showAllStats ? statRows : statRows.slice(0, 6);

  // ----- map + community reports (filtered by switched-off crime types) -----
  const visible = useMemo(() => posts.filter((r) => !hidden.has(r.type)), [posts, hidden]);
  const feed = useMemo(() => {
    const list = [...visible];
    if (sort === "near" && me) list.sort((a, b) => a.dist - b.dist);
    else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return list;
  }, [visible, sort, me]);

  function typeOf(key) {
    return meta?.crimeTypes.find((t) => t.key === key);
  }

  function toggle(key) {
    setHidden((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
    setShown(PAGE);
  }

  function showOnMap(r) {
    setFocusId(r.id);
    setFly([r.lat, r.lng]);
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  const popup = (r, t) => (
    <div className="crime-popup-inner">
      <div className="popup-type">
        <span className="crime-dot" style={{ background: t.color }} />
        <strong>{t.label}</strong>
      </div>
      <div className="popup-meta">Happened {fmtWhen(r.occurred_at)} ({timeAgo(r.occurred_at)})</div>
      {r.author && (
        <div className="popup-author">
          {r.author.avatar && <img className="popup-author-avatar" src={r.author.avatar} alt="" />}
          Posted by{" "}
          {r.author.role === "investigator" ? (
            <Link to={`/u/${r.author.id}`}><strong>@{r.author.username}</strong></Link>
          ) : (
            <strong>@{r.author.username}</strong>
          )}
          {r.author.role === "investigator" && <Badge status={r.author.status} jobType={r.author.jobType} />}
        </div>
      )}
      <p>{r.description}</p>
      <Attachments files={r.files} urlFor={fileUrl} compact />
      {!exact && (
        <div className="popup-lock">
          <Icon name="lock" size={16} />
          <span>Exact location: verified investigators only</span>
        </div>
      )}
      <ContactBox report={r} />
    </div>
  );

  return (
    <div className="page wide home">
      <section className="home-hero">
        <div>
          <h1>Crime in your area</h1>
          <p>Reports from your community. Post anonymously or show your profile — each reporter chooses. Dots fade as crimes get older.</p>
        </div>
        {user?.role !== "admin" && (
          <Link to={canReport ? "/report" : "/login"} className="btn btn-primary report-cta">
            <Icon name="plus" size={18} />
            Report a crime
          </Link>
        )}
      </section>

      {canReport && alerts > 0 && (
        <Link to="/notifications" className="alert-strip">
          <span><Icon name="bell" size={18} /> <strong>{alerts}</strong> new crime {alerts === 1 ? "alert" : "alerts"} within {fmtKm(NEAR_KM).replace(".0 ", " ")} of you</span>
          <span>View →</span>
        </Link>
      )}
      {error && <p className="error">{error}</p>}

      {/* Map + crime statistics */}
      <section className="home-grid" ref={mapRef}>
        <div className="home-map">
          <CrimeMap reports={visible} meta={meta} me={me} flyTo={fly} highlightId={focusId} renderPopup={popup} basemap={basemap} zoom={15} />
          <MapLayers value={basemap} onChange={setBasemap} />
          <button type="button" className="map-locate" onClick={locate}>
            <Icon name="crosshair" size={17} />
            My location
          </button>
          {meAddress && (
            <div className="map-me-address">
              <Icon name="mapPin" size={14} />
              <span>{meAddress}</span>
            </div>
          )}
          <div className="map-privacy">
            <Icon name="lock" size={14} />
            <span>{exact ? "Exact locations visible to you" : "Locations rounded to about 110 m"}</span>
          </div>
        </div>

        <aside className={"stats-card" + (showAllStats ? " expanded" : "")}>
          <h2>Crime statistics</h2>

          <div className="seg stats-seg">
            {PERIODS.map((p) => (
              <button key={p.key} type="button" className={period === p.key ? "on" : ""} onClick={() => setPeriod(p.key)}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="seg stats-seg">
            <button type="button" className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>
              Everywhere
            </button>
            <button
              type="button"
              className={scope === "near" ? "on" : ""}
              onClick={() => setScope("near")}
              disabled={!me}
              title={me ? "" : "Allow location to use this"}
            >
              Within {fmtKm(NEAR_KM).replace(".0 ", " ")} of me
            </button>
          </div>

          <p className="stats-total"><strong>{statPosts.length}</strong> {statPosts.length === 1 ? "crime" : "crimes"} reported</p>

          <ul className="crime-stats-list" key={`${period}-${scope}`}>
            {shownStatRows.map((t) => (
              <li
                key={t.key}
                className={(hidden.has(t.key) ? "off " : "") + (t.n === 0 ? "zero" : "")}
                onClick={() => toggle(t.key)}
                title={`${hidden.has(t.key) ? "Show" : "Hide"} ${t.label} on the map`}
              >
                <span className="crime-dot" style={{ background: t.color }} />
                <span className="stat-label">{t.label}</span>
                <span className="stat-track" style={{ background: `${t.color}2b` }}>
                  <span style={{ width: `${(t.n / maxN) * 100}%`, background: t.color }} />
                </span>
                <strong>{t.n}</strong>
              </li>
            ))}
          </ul>

          {statRows.length > 6 && (
            <button
              type="button"
              className={"stats-more" + (showAllStats ? " open" : "")}
              onClick={() => setShowAllStats((v) => !v)}
              aria-expanded={showAllStats}
            >
              {showAllStats ? "Show fewer" : `Show all ${statRows.length} crime types`}
              <Icon name="chevronDown" size={16} />
            </button>
          )}

          {geoMsg && <p className="stats-geo">{geoMsg}</p>}
        </aside>
      </section>

      {/* Community reports */}
      <section className="community">
        <div className="community-head">
          <div>
            <h2>Community reports</h2>
            <p>Newest first. Press “Show on map” to find a report.</p>
          </div>
          <div className="seg sort-seg">
            <button type="button" className={sort === "new" ? "on" : ""} onClick={() => setSort("new")}>Newest</button>
            <button type="button" className={sort === "near" ? "on" : ""} onClick={() => setSort("near")} disabled={!me}>Nearest</button>
          </div>
        </div>

        {feed.length === 0 && (
          <div className="card empty">
            <strong>No reports to show</strong>
            <p className="muted">Try another period, area or crime type.</p>
          </div>
        )}

        <div className="community-grid" key={sort}>
          {feed.slice(0, shown).map((r) => {
            const t = typeOf(r.type);
            return (
              <article key={r.id} className="report-card feed-post">
                <header className="report-card-top">
                  <span className={"feed-avatar" + (r.author ? " public" : "") + (r.author?.avatar ? " has-image" : "")} aria-hidden="true">
                    {r.author ? (r.author.avatar ? <img src={r.author.avatar} alt="" /> : r.author.username.charAt(0).toUpperCase()) : <Icon name="shield" size={18} />}
                  </span>
                  <div className="feed-head-main">
                    <div className="feed-head-line">
                      <span className="report-type">
                        <span className="crime-dot" style={{ background: t?.color }} />
                        {t?.label || r.type}
                        {t?.permanent && <span className="tag serious">Serious</span>}
                      </span>
                      <span className="report-age">{timeAgo(r.created_at)}</span>
                    </div>
                    <div className="report-when">
                      {r.author ? (
                        <span className="feed-author">
                          By{" "}
                          {r.author.role === "investigator" ? (
                            <Link to={`/u/${r.author.id}`} className="feed-author-link">@{r.author.username}</Link>
                          ) : (
                            <strong>@{r.author.username}</strong>
                          )}
                          {r.author.role === "investigator" && <Badge status={r.author.status} jobType={r.author.jobType} />}
                        </span>
                      ) : (
                        <span className="feed-anon"><Icon name="shield" size={12} /> Anonymous report</span>
                      )}
                      <span className="feed-when">Happened {fmtWhen(r.occurred_at)}{r.dist !== null && ` · ${fmtKm(r.dist)} from you`}</span>
                    </div>
                  </div>
                </header>
                <p className="report-desc">{r.description}</p>
                <Attachments files={r.files} urlFor={fileUrl} />
                <div className="report-actions">
                  <button type="button" className="btn btn-outline btn-sm map-btn" onClick={() => showOnMap(r)}>
                    <Icon name="mapPin" size={16} />
                    Show on map
                  </button>
                </div>
                {user?.role === "investigator" && !r.mine && (
                  <details className="contact">
                    <summary>Contact the reporter</summary>
                    <ContactBox report={r} />
                  </details>
                )}
              </article>
            );
          })}
        </div>

        {feed.length > shown && (
          <div className="load-more">
            <button type="button" className="btn btn-outline" onClick={() => setShown(shown + PAGE)}>Load more</button>
          </div>
        )}
      </section>
    </div>
  );
}
