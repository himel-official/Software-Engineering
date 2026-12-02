import { useEffect, useState } from "react";
import Icon from "./Icon";
import { MAP_LAYERS, getMapLayer } from "./mapStyles";

const STORAGE_KEY = "safevoice-basemap-v2";

// Remembers the chosen map style across pages and visits.
export function useBasemap(fallback = "light") {
  const [id, setId] = useState(() => {
    try {
      return getMapLayer(localStorage.getItem(STORAGE_KEY) || fallback).id;
    } catch {
      return getMapLayer(fallback).id;
    }
  });

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, id); } catch { /* storage may be unavailable */ }
  }, [id]);

  return [id, setId];
}

export default function MapLayers({ value, onChange }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function choose(id) {
    onChange(id);
    setOpen(false);
  }

  return (
    <div className="map-layers">
      <button
        type="button"
        className={"map-layers-btn" + (open ? " open" : "")}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Choose map layer"
        title="Map layers"
      >
        <Icon name="layers" size={19} />
      </button>

      {open && (
        <>
          <div className="map-layers-scrim" onClick={() => setOpen(false)} />
          <div className="map-layers-panel" role="dialog" aria-label="Map layers">
            <div className="map-layers-head">
              <div>
                <strong>Map layers</strong>
                <span>Choose a view</span>
              </div>
              <button type="button" className="map-layers-close" onClick={() => setOpen(false)} aria-label="Close map layers">
                <Icon name="x" size={15} />
              </button>
            </div>
            <div className="map-layers-grid">
              {MAP_LAYERS.map((layer) => {
                const selected = value === layer.id;
                return (
                  <button
                    type="button"
                    key={layer.id}
                    className={"map-layer-option" + (selected ? " active" : "")}
                    onClick={() => choose(layer.id)}
                    aria-pressed={selected}
                  >
                    <span className="map-layer-thumb">
                      <img src={layer.preview} alt="" loading="lazy" />
                      {selected && <span className="map-layer-check"><Icon name="check" size={12} /></span>}
                    </span>
                    <span className="map-layer-label">
                      <strong>{layer.label}</strong>
                      <small>{layer.hint}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
