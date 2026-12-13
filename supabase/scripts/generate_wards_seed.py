import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GEOJSON_PATH = ROOT / "backend" / "data" / "bhubaneswar" / "wards.geojson"
OUT_SQL = ROOT / "supabase" / "migrations" / "202612130005_seed_wards.sql"


def main() -> None:
    raw = json.loads(GEOJSON_PATH.read_text(encoding="utf-8"))
    lines = ["-- Seed 67 validated Bhubaneswar wards from wards.geojson (non-personal municipal data only)"]
    for feat in raw.get("features", []):
        props = feat.get("properties", {})
        wardno = str(props.get("wardno", "")).replace("'", "''")
        zone = str(props.get("municipalzone", "")).replace("'", "''")
        pop = int(props.get("totalwardpopulation") or 0)
        lat = float(props.get("latitudei") or 20.2961)
        lng = float(props.get("longitudei") or 85.8245)
        geom_str = json.dumps(feat["geometry"]).replace("'", "''")
        lines.append(
            f"INSERT INTO public.wards (wardno, municipalzone, population, center_latitude, center_longitude, geometry_geojson, is_demo_seed) "
            f"VALUES ('{wardno}', '{zone}', {pop}, {lat}, {lng}, '{geom_str}'::jsonb, TRUE) "
            f"ON CONFLICT (wardno) DO NOTHING;"
        )
    OUT_SQL.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Generated {len(raw.get('features', []))} ward inserts in {OUT_SQL}")


if __name__ == "__main__":
    main()
