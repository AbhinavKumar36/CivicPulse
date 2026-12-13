from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.session import create_db_engine, get_db, init_db
from app.main import create_app
from scripts.seed_database import seed_database


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_sprint4.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file}")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    get_settings.cache_clear()

    test_engine = create_db_engine(f"sqlite:///{db_file}")
    init_db(test_engine)
    TestingSessionLocal = sessionmaker(
        bind=test_engine, autocommit=False, autoflush=False, expire_on_commit=False
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    with TestingSessionLocal() as db:
        seed_database(db)

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()


def test_community_support_lifecycle(client: TestClient):
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    cats = client.get("/api/v1/categories").json()
    pothole = next(c for c in cats if c["code"] == "POTHOLE")

    created = client.post(
        "/api/v1/issues",
        json={
            "title": "Broken drain cover in Nayapalli",
            "description": "Open stormwater drain poses pedestrian hazard.",
            "category_id": pothole["id"],
            "latitude": 20.2921,
            "longitude": 85.8082,
            "location_label": "Nayapalli IRC Village",
            "ward_name": "",
            "is_anonymous": True,
        },
    ).json()
    assert created["is_anonymous"] is True
    assert created["community_support_count"] == 0
    assert created["independent_report_count"] == 1
    assert created["supported_by_me"] is False

    # Add support
    sup = client.post(f"/api/v1/issues/{created['id']}/support")
    assert sup.status_code == 200
    assert sup.json()["community_support_count"] == 1
    assert sup.json()["independent_report_count"] == 1
    assert sup.json()["supported_by_me"] is True

    # Duplicate vote prevented
    dup_sup = client.post(f"/api/v1/issues/{created['id']}/support")
    assert dup_sup.status_code == 409

    # Withdraw support
    rem = client.delete(f"/api/v1/issues/{created['id']}/support")
    assert rem.status_code == 200
    assert rem.json()["community_support_count"] == 0
    assert rem.json()["supported_by_me"] is False


def test_bhubaneswar_wards_geojson_and_spatial_lookup(client: TestClient):
    wards = client.get("/api/v1/wards").json()
    assert len(wards) == 67

    geojson = client.get("/api/v1/wards/geojson").json()
    assert geojson["type"] == "FeatureCollection"
    assert len(geojson["features"]) == 67
    sample_props = geojson["features"][0]["properties"]
    assert "wardno" in sample_props
    assert "mobilenoofcorporator" not in sample_props

    # Submit issue at W25 centroid (20.292178, 85.808273)
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    cats = client.get("/api/v1/categories").json()
    issue = client.post(
        "/api/v1/issues",
        json={
            "title": "Streetlight outage in W25",
            "description": "Dark lane near Nayapalli park.",
            "category_id": cats[0]["id"],
            "latitude": 20.292178,
            "longitude": 85.808273,
            "location_label": "Nayapalli Park",
            "ward_name": "",
            "is_anonymous": False,
        },
    ).json()
    assert "W25" in issue["ward_name"]

    filtered = client.get("/api/v1/issues?ward_name=W25").json()
    assert any(i["id"] == issue["id"] for i in filtered)


def test_websocket_connection(client: TestClient):
    with client.websocket_connect("/ws") as ws:
        msg = ws.receive_json()
        assert msg["event"] == "ws.connected"
        assert msg["payload"]["status"] == "ok"
