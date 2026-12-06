import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, CircleMarker, Circle, Marker, Tooltip, Popup, ZoomControl, AttributionControl, useMapEvents, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { MAP_CENTER, MAP_ZOOM } from "../config";
import { dotOpacity } from "../utils";
import { getMapLayer } from "./mapStyles";

// Blue dot for the visitor's current location (styled in index.css)
const meIcon = L.divIcon({
  className: "me-marker",
  html: '<span class="me-halo"></span><span class="me-dot"></span>',
  iconSize: [72, 72],
  iconAnchor: [36, 36],
});

// Teal pin for the report location picker
const pickIcon = L.divIcon({
  className: "pick-marker",
  html: '<span class="pick-pin"></span>',
  iconSize: [34, 44],
  iconAnchor: [17, 42],
});

function ClickHandler({ onClick }) {
  useMapEvents({ click: (e) => onClick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView(target, Math.max(map.getZoom(), 14));
  }, [target, map]);
  return null;
}

// Every report is a dot in its crime-type colour. Opacity = how recent
// (serious crimes such as murder never fade). me = {lat, lng} -> blue marker.
export default function CrimeMap({
  reports = [], meta, onMapClick, picked, pickedColor = "#0B6B67", renderPopup,
  flyTo, me, meLabel = null, highlightId, height = "100%", zoomPosition = "bottomright",
  zoom = MAP_ZOOM, basemap = "light", pin = null, pinMode = false,
}) {
  const types = useMemo(() => Object.fromEntries((meta?.crimeTypes || []).map((t) => [t.key, t])), [meta]);
  const layer = useMemo(() => getMapLayer(basemap), [basemap]);

  return (
    <MapContainer
      center={picked ? [picked.lat, picked.lng] : MAP_CENTER}
      zoom={zoom}
      preferCanvas
      zoomControl={false}
      attributionControl={false}
      className={`map-${layer.id}${pinMode ? " map-pinmode" : ""}`}
      style={{ height, width: "100%" }}
    >
      <TileLayer attribution={layer.attribution} url={layer.url} maxZoom={layer.maxZoom} />
      {layer.roads && (
        <TileLayer attribution="" url={layer.roads} maxZoom={layer.maxZoom} opacity={0.9} />
      )}
      {layer.labels && (
        <TileLayer attribution="" url={layer.labels} maxZoom={layer.maxZoom} opacity={0.92} />
      )}
      <ZoomControl position={zoomPosition} />
      <AttributionControl position="bottomright" prefix={false} />
      {onMapClick && <ClickHandler onClick={onMapClick} />}
      <FlyTo target={flyTo} />

      {meta &&
        reports.map((r) => {
          const t = types[r.type];
          if (!t) return null;
          const color = t.color || "#EF4444";
          const op = dotOpacity(r, t, meta);
          const hl = highlightId === r.id;
          return (
            <CircleMarker
              key={r.id}
              center={[r.lat, r.lng]}
              radius={hl ? 10 : 7}
              pathOptions={{
                color: hl ? "#111827" : "#ffffff",
                weight: hl ? 2 : 0.8,
                opacity: hl ? 1 : 0.82,
                fillColor: color,
                fillOpacity: op,
              }}
            >
              {renderPopup && (
                <Popup className="crime-popup" closeButton={false} autoPan padding={[24, 24]}>
                  {renderPopup(r, t)}
                </Popup>
              )}
            </CircleMarker>
          );
        })}

      {pin && (
        <Marker position={[pin.lat, pin.lng]} icon={pickIcon} keyboard={false}>
          <Tooltip permanent direction="top" offset={[0, -40]} className="pin-tooltip">
            <span className="pin-tooltip-title">{pin.title || "Pinned location"}</span>
            {pin.subtitle && <span className="pin-tooltip-address">{pin.subtitle}</span>}
          </Tooltip>
        </Marker>
      )}

      {picked && (
        <>
          <Circle
            center={[picked.lat, picked.lng]}
            radius={110}
            pathOptions={{ color: pickedColor, weight: 1.4, opacity: 0.7, dashArray: "6 6", fillColor: pickedColor, fillOpacity: 0.09 }}
          />
          <Marker position={[picked.lat, picked.lng]} icon={pickIcon} keyboard={false} />
        </>
      )}

      {me?.accuracy > 20 && (
        <Circle
          center={[me.lat, me.lng]}
          radius={Math.min(me.accuracy, 500)}
          pathOptions={{ color: "#2563eb", weight: 1, opacity: 0.35, fillColor: "#2563eb", fillOpacity: 0.08 }}
        />
      )}
      {me && (
        <Marker position={[me.lat, me.lng]} icon={meIcon} keyboard={false}>
          {meLabel && <Tooltip permanent direction="top" offset={[0, -18]}>{meLabel}</Tooltip>}
        </Marker>
      )}
    </MapContainer>
  );
}
