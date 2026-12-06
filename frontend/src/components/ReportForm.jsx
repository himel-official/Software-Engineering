import { useEffect, useState } from "react";
import CrimeMap from "./CrimeMap";
import { api } from "../api";
import FilePicker from "./FilePicker";
import Attachments from "./Attachments";
import Icon from "./Icon";
import { useAuth } from "../AuthContext";
import { readAppSettings } from "../AppSettingsContext";
import { useMeta } from "../MetaContext";
import { MAX_FILE_MB } from "../utils";

const MAX_FILES = 5;
const toLocalInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

// Used for both "new report" and "edit report". onSubmit receives a FormData (fields + attached files).
export default function ReportForm({ initial, submitLabel, onSubmit, onCancel, showAfter = true }) {
  const meta = useMeta();
  const { user } = useAuth();
  const [type, setType] = useState(initial?.type || "");
  const [isPublic, setIsPublic] = useState(initial ? !!initial.is_public : readAppSettings().defaultIdentity === "public");
  const [description, setDescription] = useState(initial?.description || "");
  const [occurredAt, setOccurredAt] = useState(toLocalInput(initial ? new Date(initial.occurred_at) : new Date()));
  const [pos, setPos] = useState(
    initial && Number.isFinite(Number(initial.lat)) && Number.isFinite(Number(initial.lng))
      ? { lat: Number(initial.lat), lng: Number(initial.lng) }
      : null
  );
  const [address, setAddress] = useState("");
  const [addressBusy, setAddressBusy] = useState(false);
  const [fly, setFly] = useState(null);
  const [newFiles, setNewFiles] = useState([]);
  const [removed, setRemoved] = useState([]); // ids of existing attachments to delete (edit only)
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const existing = (initial?.files || []).filter((f) => !removed.includes(f.id));
  const room = MAX_FILES - existing.length;

  const now = toLocalInput(new Date());
  const today = now.slice(0, 10);
  const datePart = occurredAt.slice(0, 10);
  const timePart = occurredAt.slice(11, 16);
  const setDate = (d) => setOccurredAt(`${d}T${timePart || "00:00"}`);
  const setTime = (t) => setOccurredAt(`${datePart}T${t}`);

  useEffect(() => {
    if (!pos) { setAddress(""); return; }
    let cancelled = false;
    setAddressBusy(true);
    const timer = setTimeout(() => {
      api(`/geo/reverse?lat=${pos.lat}&lng=${pos.lng}`)
        .then((d) => { if (!cancelled) setAddress(d.address || ""); })
        .catch(() => { if (!cancelled) setAddress(""); })
        .finally(() => { if (!cancelled) setAddressBusy(false); });
    }, 450);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pos]);

  function useMyLocation() {
    setError("");
    if (!navigator.geolocation) return setError("Your browser does not support location. Click on the map instead.");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPos(here);
        setFly([here.lat, here.lng]);
      },
      () => setError("Could not get your location. Click on the map instead.")
    );
  }

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!type) return setError("Choose the type of crime.");
    if (!occurredAt) return setError("Enter when it happened.");
    if (description.trim().length < 10) return setError("Please describe what happened (at least 10 characters).");
    if (!pos) return setError("Click on the map to mark where it happened.");

    const data = new FormData();
    data.append("type", type);
    data.append("description", description);
    data.append("lat", pos.lat);
    data.append("lng", pos.lng);
    data.append("occurredAt", new Date(occurredAt).toISOString());
    data.append("isPublic", isPublic ? "true" : "false");
    if (removed.length) data.append("removeFileIds", JSON.stringify(removed));
    newFiles.forEach((f) => data.append("files", f));
    setBusy(true);
    try {
      await onSubmit(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!meta) return <p>Loading...</p>;

  return (
    <form onSubmit={submit} className="report-form">
      <div className="report-layout">
        <div className="report-card card">
          {error && <p className="form-error" role="alert">{error}</p>}

          <section className="report-section">
            <div className="step-head">
              <span className="step-num">1</span>
              <h2>Type of crime</h2>
            </div>
            <div className="type-grid">
              {meta.crimeTypes.map((t) => (
                <button
                  type="button"
                  key={t.key}
                  className={"type-pick" + (type === t.key ? " on" : "")}
                  onClick={() => setType(t.key)}
                  aria-pressed={type === t.key}
                  style={{ "--c": t.color }}
                >
                  <span className="crime-dot" style={{ background: t.color }} />
                  <span>{t.label}</span>
                  {type === t.key && <Icon name="check" size={17} className="type-check" />}
                </button>
              ))}
            </div>
          </section>

          <section className="report-section">
            <div className="step-head">
              <span className="step-num">2</span>
              <h2>How should this report appear?</h2>
            </div>
            <div className="identity-grid">
              <button
                type="button"
                className={"identity-option" + (!isPublic ? " on" : "")}
                onClick={() => setIsPublic(false)}
                aria-pressed={!isPublic}
              >
                <span className="identity-icon"><Icon name="shield" size={19} /></span>
                <span className="identity-text">
                  <strong>Anonymous</strong>
                  <small>Nobody sees your username or profile. Your report shows as anonymous.</small>
                </span>
                {!isPublic && <span className="identity-check"><Icon name="check" size={13} /></span>}
              </button>

              <button
                type="button"
                className={"identity-option" + (isPublic ? " on" : "")}
                onClick={() => setIsPublic(true)}
                aria-pressed={isPublic}
              >
                <span className="identity-icon"><Icon name="user" size={19} /></span>
                <span className="identity-text">
                  <strong>Show my profile</strong>
                  <small>Your username and profile badge will appear on this report.</small>
                </span>
                {isPublic && <span className="identity-check"><Icon name="check" size={13} /></span>}
              </button>
            </div>
            <p className="identity-note">
              {isPublic
                ? <>This will be posted publicly as <strong>@{user?.username}</strong>{user?.role === "investigator" ? " with your investigator badge." : "."}</>
                : "Your identity stays hidden from the public and from investigators."}
            </p>
          </section>

          <section className="report-section">
            <div className="step-head">
              <span className="step-num">3</span>
              <h2>When did it happen?</h2>
            </div>
            <div className="report-when-grid">
              <label>
                Date
                <input type="date" value={datePart} max={today} onChange={(e) => setDate(e.target.value)} required />
              </label>
              <label>
                Time
                <input type="time" value={timePart} max={datePart === today ? now.slice(11, 16) : undefined} onChange={(e) => setTime(e.target.value)} required />
              </label>
            </div>
          </section>

          <section className="report-section">
            <div className="step-head">
              <span className="step-num">4</span>
              <h2>What happened?</h2>
            </div>
            <label>
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={6}
                minLength={10}
                maxLength={1000}
                placeholder="Describe what happened. Only the details that are useful to investigators."
                required
              />
            </label>
            <div className="desc-meta">
              <span>10–1000 characters</span>
              <span>{description.length} / 1000</span>
            </div>
            <div className="report-warning">
              <Icon name="alertTriangle" size={18} />
              <span>Do not write names or personal details of anyone, including yourself.</span>
            </div>
          </section>

          <section className="report-section evidence-section">
            <strong className="evidence-title">Evidence <span className="muted">(optional: pictures, videos, PDFs, documents)</span></strong>
            {existing.length > 0 && (
              <div className="existing-files">
                {existing.map((f) => (
                  <div key={f.id} className="row between existing-file">
                    <div className="grow"><Attachments files={[f]} urlFor={(x) => `/api/reports/files/${x.id}`} compact /></div>
                    <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setRemoved([...removed, f.id])}>Remove</button>
                  </div>
                ))}
              </div>
            )}
            <FilePicker files={newFiles} onChange={setNewFiles} max={room} onError={setError} disabled={room <= 0} />
            <small className="muted evidence-help">
              Up to {MAX_FILES} files, {MAX_FILE_MB} MB each. Everything you attach is visible to everyone, so do not show faces,
              number plates or documents with personal details. Location data is removed from photos automatically.
            </small>
          </section>

          <div className="report-actions">
            <button className="btn btn-primary" disabled={busy}>
              <Icon name="send" size={17} />
              {busy ? "Saving..." : submitLabel}
            </button>
            {onCancel && (
              <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
            )}
          </div>
        </div>

        <aside className="report-side">
          <div className="report-map-card card">
            <div className="report-map-head">
              <div className="step-head">
                <span className="step-num">5</span>
                <h2>Where did it happen?</h2>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={useMyLocation}>
                <Icon name="crosshair" size={16} />
                Use my location
              </button>
            </div>
            <div className="report-picker">
              <CrimeMap meta={meta} onMapClick={setPos} picked={pos} flyTo={fly} zoom={14} basemap="detailed" zoomPosition="bottomright" />
              {!pos && <div className="map-tip">Click the map to place the marker</div>}
            </div>
            <p className="map-hint">
              <Icon name="lock" size={15} />
              <span>The public map shows this spot only approximately (about 100 m). The dashed circle shows the area other people will see.</span>
            </p>
            {pos && (
              <div className="map-address">
                <Icon name="mapPin" size={16} />
                <span>{addressBusy ? "Finding the address..." : address || "Approximate location selected"}</span>
              </div>
            )}
          </div>

          {showAfter && (
            <div className="after-card card">
              <h2>After you submit</h2>
              <ul>
                <li><Icon name="check" size={16} /> It appears on the public map as a dot that fades over time.</li>
                <li><Icon name="check" size={16} /> Verified investigators may contact you in an encrypted chat. Your real identity is never shown.</li>
                <li><Icon name="check" size={16} /> You can edit or manage the report later under My reports.</li>
              </ul>
            </div>
          )}
        </aside>
      </div>
    </form>
  );
}
