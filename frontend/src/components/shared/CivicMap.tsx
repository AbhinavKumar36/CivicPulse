import { useLanguage } from "@/app/providers/LanguageProvider";
import { LocateFixed } from "lucide-react";
import { useState } from "react";
import { CircleMarker, GeoJSON, MapContainer, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { EmergencyIncident, Hotspot, IssueSummary } from "@/types/civic";

const BHUBANESWAR_CENTER: [number, number] = [20.2961, 85.8245];

const PRIORITY_COLORS: Record<string, string> = {
  critical: "#DC2626",
  high: "#EA580C",
  medium: "#D97706",
  low: "#4F46E5",
};

function ClickPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function LocateMeControl({
  onLocated,
}: {
  onLocated: (lat: number, lng: number) => void;
}) {
  const map = useMap();
  const { t } = useLanguage();
  const [locating, setLocating] = useState(false);

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        map.flyTo([lat, lng], 15, { duration: 0.8 });
        onLocated(lat, lng);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        handleLocate();
      }}
      title="Center map on my current location"
      className="absolute right-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md hover:bg-slate-50"
    >
      <LocateFixed className={`h-3.5 w-3.5 text-emerald-700 ${locating ? "animate-pulse" : ""}`} />
      <span>{locating ? t("common.locating") : t("common.locateMe")}</span>
    </button>
  );
}

export function CivicMap({
  issues = [],
  hotspots = [],
  incidents = [],
  wardGeoJson,
  selectedWardNo,
  selectedLocation,
  onSelectLocation,
  onSelectIssue,
  onSelectIncident,
  onSelectWard,
  heightClass = "h-[380px]",
}: {
  issues?: IssueSummary[];
  hotspots?: Hotspot[];
  incidents?: EmergencyIncident[];
  wardGeoJson?: GeoJSON.FeatureCollection | null;
  selectedWardNo?: string;
  selectedLocation?: { lat: number; lng: number } | null;
  onSelectLocation?: (lat: number, lng: number) => void;
  onSelectIssue?: (issueId: string) => void;
  onSelectIncident?: (incidentId: string) => void;
  onSelectWard?: (wardno: string) => void;
  heightClass?: string;
}) {
  const { t } = useLanguage();
  const [myLocation, setMyLocation] = useState<{ lat: number; lng: number } | null>(null);
  const validIssues = issues.filter(
    (i) => Number.isFinite(i.latitude) && Number.isFinite(i.longitude)
  );
  const validIncidents = incidents.filter(
    (i) => Number.isFinite(i.latitude) && Number.isFinite(i.longitude)
  );

  const center: [number, number] = selectedLocation
    ? [selectedLocation.lat, selectedLocation.lng]
    : validIncidents[0]
      ? [validIncidents[0].latitude, validIncidents[0].longitude]
      : validIssues[0]
        ? [validIssues[0].latitude, validIssues[0].longitude]
        : BHUBANESWAR_CENTER;

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-border ${heightClass}`}>
      <MapContainer center={center} zoom={12} className="h-full w-full z-0">
        <LocateMeControl
          onLocated={(lat, lng) => {
            setMyLocation({ lat, lng });
            if (onSelectLocation) onSelectLocation(lat, lng);
          }}
        />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {onSelectLocation ? <ClickPicker onPick={onSelectLocation} /> : null}

        {wardGeoJson && wardGeoJson.features?.length ? (
          <GeoJSON
            key={`wards-${selectedWardNo || "all"}`}
            data={wardGeoJson}
            style={(feature) => {
              const wardno = String(feature?.properties?.wardno || "");
              const isSelected = selectedWardNo && wardno === selectedWardNo;
              return {
                color: isSelected ? "#4F46E5" : "#64748B",
                weight: isSelected ? 2.5 : 1,
                fillColor: isSelected ? "#4F46E5" : "#94A3B8",
                fillOpacity: isSelected ? 0.16 : 0.05,
              };
            }}
            onEachFeature={(feature, layer) => {
              const wardno = String(feature?.properties?.wardno || "");
              const zone = String(feature?.properties?.municipalzone || "");
              layer.bindTooltip(`${wardno} • ${zone}`, { sticky: true });
              if (onSelectWard && wardno) {
                layer.on("click", () => onSelectWard(wardno));
              }
            }}
          />
        ) : null}

        {myLocation ? (
          <CircleMarker
            center={[myLocation.lat, myLocation.lng]}
            radius={9}
            pathOptions={{ color: "#1D4ED8", fillColor: "#3B82F6", fillOpacity: 0.9, weight: 2.5 }}
          >
            <Popup>
              <div className="text-xs font-semibold">{t("common.yourLocation")}</div>
            </Popup>
          </CircleMarker>
        ) : null}

        {selectedLocation ? (
          <CircleMarker
            center={[selectedLocation.lat, selectedLocation.lng]}
            radius={10}
            pathOptions={{ color: "#4F46E5", fillColor: "#4F46E5", fillOpacity: 0.45 }}
          >
            <Popup>
              <div className="text-xs font-medium">
                Selected Location: {selectedLocation.lat.toFixed(5)}, {selectedLocation.lng.toFixed(5)}
              </div>
            </Popup>
          </CircleMarker>
        ) : null}

        {hotspots.map((hs) => (
          <CircleMarker
            key={hs.hotspot_id}
            center={[hs.center_latitude, hs.center_longitude]}
            radius={18 + Math.min(18, hs.distinct_issues * 4)}
            pathOptions={{
              color: "#D97706",
              fillColor: "#F59E0B",
              fillOpacity: 0.2,
              dashArray: "4 4",
            }}
          >
            <Popup>
              <div className="text-xs space-y-1">
                <p className="font-bold">{hs.hotspot_id} ({hs.recurrence_level})</p>
                <p>Issues: {hs.distinct_issues} • Reports: {hs.independent_reports}</p>
                <p>Avg Priority: {hs.average_priority.toUpperCase()} ({hs.average_priority_score}/100)</p>
                <p>Categories: {hs.categories.join(", ")}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}

        {validIssues.map((issue) => {
          const isResolved = issue.status === "resolved" || issue.status === "closed";
          const color = isResolved ? "#15803D" : PRIORITY_COLORS[issue.priority] || "#4F46E5";
          return (
            <CircleMarker
              key={issue.id}
              center={[issue.latitude, issue.longitude]}
              radius={8}
              pathOptions={{ color, fillColor: color, fillOpacity: 0.85, weight: 2 }}
              eventHandlers={
                onSelectIssue
                  ? {
                      click: () => onSelectIssue(issue.id),
                    }
                  : undefined
              }
            >
              <Popup>
                <div className="text-xs space-y-1 max-w-[220px]">
                  <p className="font-mono font-bold">{issue.reference_code}</p>
                  <p className="font-semibold">{issue.title}</p>
                  <p>
                    {issue.category_name} • {issue.priority.toUpperCase()} • {issue.status}
                  </p>
                  <p className="text-slate-500">{issue.location_label}</p>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {validIncidents.map((inc) => (
          <CircleMarker
            key={inc.id}
            center={[inc.latitude, inc.longitude]}
            radius={12}
            pathOptions={{
              color: "#991B1B",
              fillColor: inc.status === "sos_active" ? "#DC2626" : "#F97316",
              fillOpacity: 0.9,
              weight: 3,
            }}
            eventHandlers={
              onSelectIncident
                ? {
                    click: () => onSelectIncident(inc.id),
                  }
                : undefined
            }
          >
            <Popup>
              <div className="text-xs space-y-1 max-w-[220px]">
                <p className="font-mono font-bold text-red-700">{inc.reference_code} (EMERGENCY)</p>
                <p className="font-semibold">{inc.title}</p>
                <p>Severity: {inc.severity.toUpperCase()} • Status: {inc.status}</p>
                <p className="text-slate-500">{inc.location_label}</p>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
