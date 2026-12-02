import { useEffect, useState } from "react";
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

  useEffect(() => {
    api("/reports/map")
      .then((d) => {
        setReports(d.reports);
        setExact(!!d.exact);
      })
      .catch((e) => setError(e.message));
  }, [user]);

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
      <MapLayers value={basemap} onChange={setBasemap} />
      <aside className="legend">
        <div className="legend-head">
          <strong>Full map</strong>
          <button type="button" className="btn btn-outline btn-sm" onClick={locate}>
            <Icon name="crosshair" size={16} />
            My location
          </button>
        </div>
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
      <div className="map-privacy">
        <Icon name="lock" size={14} />
        <span>{exact ? "Exact locations visible to you" : "Locations rounded to about 110 m"}</span>
      </div>
    </div>
  );
}
