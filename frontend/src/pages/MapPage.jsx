import { useEffect, useRef, useState } from "react";
import CrimeMap from "../components/CrimeMap";
import MapLayers, { useBasemap } from "../components/MapLayers";
import ContactBox from "../components/ContactBox";
import Attachments from "../components/Attachments";
import Icon from "../components/Icon";
import { useAuth } from "../AuthContext";
import { useMeta } from "../MetaContext";
import { api } from "../api";
import { fmtWhen, timeAgo, shortAddress } from "../utils";

// Full-screen map version (no posts or statistics)
export default function MapPage() {
  const { user } = useAuth();
  const meta = useMeta();
  const [reports, setReports] = useState([]);
  const [exact, setExact] = useState(false);
  const [me, setMe] = useState(null);
  const [meAddress, setMeAddress] = useState("");
  const [fly, setFly] = useState(null);
  const [error, setError] = useState("");
  const [basemap, setBasemap] = useBasemap("detailed");
  const [showLegend, setShowLegend] = useState(true);

  // Place search
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchId = useRef(0);
  const pickedQuery = useRef("");

  // Dropped pin
  const [pin, setPin] = useState(null);
  const [pinMode, setPinMode] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const pinMenuRef = useRef(null);

  useEffect(() => {
    if (!pinMenuOpen) return;
    const onPointer = (e) => {
      if (!pinMenuRef.current?.contains(e.target)) setPinMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setPinMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [pinMenuOpen]);

  useEffect(() => {
    api("/reports/map")
      .then((d) => {
        setReports(d.reports);
        setExact(!!d.exact);
      })
      .catch((e) => setError(e.message));
  }, [user]);

  function runSearch(text) {
    const q = text.trim();
    if (q.length < 3) return;
    const id = ++searchId.current;
    setSearching(true);
    setSearchError("");
    api(`/geo/search?q=${encodeURIComponent(q)}`)
      .then((d) => {
        if (id !== searchId.current) return;
        const list = d.results || [];
        setResults(list);
        if (!list.length) setSearchError("No places found");
      })
      .catch((e) => {
        if (id !== searchId.current) return;
        setResults([]);
        setSearchError(e.message);
      })
      .finally(() => {
        if (id === searchId.current) setSearching(false);
      });
  }

  useEffect(() => {
    const q = query.trim();
    if (q === pickedQuery.current) return;
    if (q.length < 3) {
      searchId.current += 1;
      setResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }
    const timer = setTimeout(() => runSearch(q), 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function pickResult(r) {
    const parts = r.label.split(",").map((s) => s.trim()).filter(Boolean);
    const subtitle = shortAddress({ details: r.details, address: r.label }) || parts.slice(1, 4).join(", ");
    pickedQuery.current = r.label;
    setQuery(r.label);
    setResults([]);
    setSearchError("");
    setPinMode(false);
    setPin({ lat: r.lat, lng: r.lng, title: parts[0] || "Pinned location", subtitle, full: r.label });
    setCopiedPin(false);
    setPinMenuOpen(false);
    setFly([r.lat, r.lng]);
  }

  function clearSearch() {
    pickedQuery.current = "";
    setQuery("");
    setResults([]);
    setSearchError("");
  }

  function submitSearch(e) {
    e.preventDefault();
    if (results.length) pickResult(results[0]);
    else runSearch(query);
  }

  function dropPin({ lat, lng }) {
    setPinMode(false);
    setPin({ lat, lng, title: "", subtitle: "", full: "" });
    setCopiedPin(false);
    setPinMenuOpen(false);
    const update = (title, full = "") =>
      setPin((p) => (p && p.lat === lat && p.lng === lng ? { ...p, title, full } : p));
    api(`/geo/reverse?lat=${lat}&lng=${lng}`)
      .then((d) => update(shortAddress(d) || d.address || "Pinned location", d.address || ""))
      .catch(() => update("Pinned location"));
  }

  function removePin() {
    setPinMenuOpen(false);
    setCopiedPin(false);
    setPin(null);
  }

  function copyCoords() {
    if (!pin) return;
    navigator.clipboard
      ?.writeText(`${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`)
      .then(() => {
        setCopiedPin(true);
        setTimeout(() => setCopiedPin(false), 1600);
      })
      .catch(() => {});
  }

  function locate() {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        setMe(here);
        setFly([here.lat, here.lng]);
        setMeAddress("");
        api(`/geo/reverse?lat=${here.lat}&lng=${here.lng}`).then((d) => setMeAddress(shortAddress(d))).catch(() => {});
      },
      () => setError("Could not get your location")
    );
  }
  useEffect(() => { locate(); }, []);

  const pinFullLabel = pin ? pin.full || [pin.title, pin.subtitle].filter(Boolean).join(", ") : "";
  const pinMapsUrl = pin ? `https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}` : "#";

  return (
    <div className="map-wrap">
      <CrimeMap
        reports={reports}
        meta={meta}
        me={me}
        flyTo={fly}
        basemap={basemap}
        zoom={14}
        zoomPosition="topleft"
        pin={pin}
        pinMode={pinMode}
        onMapClick={pinMode ? dropPin : undefined}
        renderPopup={(r, t) => (
          <div className="crime-popup-inner">
            <div className="popup-type">
              <span className="crime-dot" style={{ background: t.color }} />
              <strong>{t.label}</strong>
            </div>
            <div className="popup-meta">Happened {fmtWhen(r.occurred_at)} ({timeAgo(r.occurred_at)})</div>
            <p>{r.description}</p>
            <Attachments files={r.files} urlFor={(f) => `/api/reports/files/${f.id}`} compact />
            {!exact && (
              <div className="popup-lock">
                <Icon name="lock" size={16} />
                <span>Exact location: verified investigators only</span>
              </div>
            )}
            <ContactBox report={r} />
          </div>
        )}
      />

      <div className="map-search">
        <form className="map-search-bar" onSubmit={submitSearch} role="search">
          <Icon name="search" size={17} className="map-search-icon" />
          <input
            type="text"
            value={query}
            placeholder="Search place or address"
            autoComplete="off"
            spellCheck="false"
            aria-label="Search the map"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                clearSearch();
                e.currentTarget.blur();
              } else if (e.key === "Enter" && results.length) {
                e.preventDefault();
                pickResult(results[0]);
              }
            }}
          />
          {query && (
            <button type="button" className="map-search-clear" onClick={clearSearch} aria-label="Clear search" title="Clear search">
              <Icon name="x" size={14} />
            </button>
          )}
          <button
            type="button"
            className={"map-pin-btn" + (pinMode ? " active" : "")}
            onClick={() => setPinMode((v) => !v)}
            aria-pressed={pinMode}
            title={pinMode ? "Cancel pin" : "Drop a pin"}
          >
            <Icon name="mapPin" size={17} />
            <span>{pinMode ? "Cancel" : "Pin"}</span>
          </button>
        </form>

        {pinMode && <div className="map-search-hint">Tap anywhere on the map to drop a pin</div>}
        {!pinMode && searching && <div className="map-search-status">Searching…</div>}
        {!pinMode && !searching && searchError && <div className="map-search-status error">{searchError}</div>}
        {!pinMode && results.length > 0 && (
          <ul className="map-search-results">
            {results.map((r, i) => {
              const [head, ...rest] = r.label.split(",");
              return (
                <li key={`${r.lat},${r.lng},${i}`}>
                  <button type="button" onClick={() => pickResult(r)}>
                    <Icon name="mapPin" size={15} />
                    <span>
                      <strong>{head}</strong>
                      {rest.join(",").trim() && <small>{rest.join(",").trim()}</small>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <MapLayers value={basemap} onChange={setBasemap} />

      {pin && (
        <div className="map-pin-card" ref={pinMenuRef}>
          <div className="map-pin-card-head">
            <span className="map-pin-card-icon"><Icon name="mapPin" size={16} /></span>
            <div className="map-pin-card-text">
              <span className="map-pin-card-eyebrow">Pinned location</span>
              <strong>{pin.title || "Looking up address…"}</strong>
              {pin.subtitle && <span className="map-pin-card-address">{pin.subtitle}</span>}
            </div>
            <button
              type="button"
              className={"map-pin-menu-btn" + (pinMenuOpen ? " open" : "")}
              onClick={() => setPinMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={pinMenuOpen}
              aria-label="Pin details and actions"
              title="Pin details and actions"
            >
              <Icon name="moreVertical" size={18} />
            </button>
          </div>

          {pinMenuOpen && (
            <div className="map-pin-menu" role="menu" aria-label="Pin details and actions">
              <p className="map-pin-menu-title">Pin details</p>
              {pinFullLabel && <p className="map-pin-menu-address">{pinFullLabel}</p>}
              <dl className="map-pin-menu-grid">
                <div>
                  <dt>Latitude</dt>
                  <dd>{pin.lat.toFixed(6)}</dd>
                </div>
                <div>
                  <dt>Longitude</dt>
                  <dd>{pin.lng.toFixed(6)}</dd>
                </div>
              </dl>
              <div className="map-pin-menu-actions">
                <button type="button" role="menuitem" onClick={copyCoords}>
                  <Icon name={copiedPin ? "check" : "copy"} size={14} />
                  {copiedPin ? "Copied" : "Copy coordinates"}
                </button>
                <a href={pinMapsUrl} target="_blank" rel="noreferrer" role="menuitem">
                  <Icon name="externalLink" size={14} />
                  Open in Google Maps
                </a>
                <button type="button" role="menuitem" className="danger" onClick={removePin}>
                  <Icon name="x" size={14} />
                  Remove pin
                </button>
              </div>
            </div>
          )}

          <div className="map-pin-card-foot">
            <span className="map-pin-coords">
              <Icon name="crosshair" size={12} />
              {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </span>
          </div>
        </div>
      )}

      {showLegend ? (
        <aside className="legend">
          <div className="legend-head">
            <strong>Full map</strong>
            <button
              type="button"
              className="legend-close"
              onClick={() => setShowLegend(false)}
              aria-label="Hide crime list"
              title="Hide crime list"
            >
              <Icon name="chevronRight" size={18} />
            </button>
          </div>
          <button type="button" className="btn btn-outline btn-sm legend-locate" onClick={locate}>
            <Icon name="crosshair" size={16} />
            My location
          </button>
          {meAddress && <p className="legend-address"><Icon name="mapPin" size={14} /> {meAddress}</p>}
          {error && <p className="error">{error}</p>}
          <ul>
            {meta?.crimeTypes.map((t) => (
              <li key={t.key} style={{ cursor: "default" }}>
                <span className="crime-dot" style={{ background: t.color }} />
                <span className="grow">{t.label}</span>
              </li>
            ))}
          </ul>
          <p className="legend-note">Dots fade over 90 days. Kidnapping, Murder and Rape stay solid.</p>
        </aside>
      ) : (
        <button
          type="button"
          className="btn btn-outline btn-sm legend-open"
          onClick={() => setShowLegend(true)}
          aria-label="Show crime list"
          title="Show crime list"
        >
          <Icon name="list" size={16} />
          Crime list
        </button>
      )}
      <div className="map-privacy">
        <Icon name="lock" size={14} />
        <span>{exact ? "Exact locations visible to you" : "Locations rounded to about 110 m"}</span>
      </div>
    </div>
  );
}
