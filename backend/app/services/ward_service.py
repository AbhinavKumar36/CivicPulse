from functools import lru_cache
import json
from pathlib import Path
from typing import Any

WARDS_GEOJSON_PATH = Path(__file__).resolve().parents[2] / "data" / "bhubaneswar" / "wards.geojson"


def _point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        intersects = ((yi > lat) != (yj > lat)) and (
            lng < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def _point_in_polygon(lng: float, lat: float, coords: list[Any], geom_type: str) -> bool:
    if geom_type == "Polygon" and coords:
        if not _point_in_ring(lng, lat, coords[0]):
            return False
        for hole in coords[1:]:
            if _point_in_ring(lng, lat, hole):
                return False
        return True
    if geom_type == "MultiPolygon":
        for poly in coords:
            if poly and _point_in_ring(lng, lat, poly[0]):
                return True
    return False


@lru_cache
def _load_validated_geojson() -> dict[str, Any]:
    if not WARDS_GEOJSON_PATH.exists():
        return {"type": "FeatureCollection", "features": [], "valid": False}

    raw = json.loads(WARDS_GEOJSON_PATH.read_text(encoding="utf-8"))
    sanitized_features: list[dict[str, Any]] = []
    for feat in raw.get("features", []):
        geom = feat.get("geometry") or {}
        props = feat.get("properties") or {}
        wardno = str(props.get("wardno") or "").strip()
        if not wardno or geom.get("type") not in ("Polygon", "MultiPolygon"):
            continue
        sanitized_features.append(
            {
                "type": "Feature",
                "id": feat.get("id"),
                "geometry": geom,
                "properties": {
                    "wardno": wardno,
                    "municipalzone": str(props.get("municipalzone") or ""),
                    "totalwardpopulation": int(props.get("totalwardpopulation") or 0),
                    "latitudei": float(props.get("latitudei") or 0.0),
                    "longitudei": float(props.get("longitudei") or 0.0),
                },
            }
        )
    return {
        "type": "FeatureCollection",
        "features": sanitized_features,
        "valid": True,
    }


def get_sanitized_geojson() -> dict[str, Any]:
    data = _load_validated_geojson()
    return {
        "type": "FeatureCollection",
        "features": data["features"],
    }


def list_wards() -> list[dict[str, Any]]:
    data = _load_validated_geojson()
    wards = [
        {
            "wardno": f["properties"]["wardno"],
            "municipalzone": f["properties"]["municipalzone"],
            "population": f["properties"]["totalwardpopulation"],
            "center_latitude": f["properties"]["latitudei"],
            "center_longitude": f["properties"]["longitudei"],
        }
        for f in data["features"]
    ]
    wards.sort(key=lambda w: (len(w["wardno"]), w["wardno"]))
    return wards


def find_ward_for_coordinates(latitude: float, longitude: float) -> str | None:
    data = _load_validated_geojson()
    for feat in data["features"]:
        geom = feat["geometry"]
        if _point_in_polygon(longitude, latitude, geom.get("coordinates", []), geom.get("type", "")):
            props = feat["properties"]
            zone = props["municipalzone"]
            return f"{props['wardno']} ({zone})" if zone else props["wardno"]
    return None
