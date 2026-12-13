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
    db_file = tmp_path / "test_sprint2.db"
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


def test_intelligence_priority_duplicates_and_hotspots(client: TestClient):
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    cats = client.get("/api/v1/categories").json()
    pothole = next(c for c in cats if c["code"] == "POTHOLE")

    r1 = client.post(
        "/api/v1/issues",
        json={
            "title": "Deep pothole near school gate",
            "description": "Urgent accident risk near Sahid Nagar school gate.",
            "category_id": pothole["id"],
            "latitude": 20.2905,
            "longitude": 85.8452,
            "location_label": "Sahid Nagar",
            "ward_name": "Ward 12",
            "is_anonymous": False,
        },
    )
    assert r1.status_code == 201
    issue1 = r1.json()
    assert issue1["priority_score"] is not None
    assert "Score" in issue1["priority_explanation"]

    # Priority analysis endpoint
    pa = client.get(f"/api/v1/issues/{issue1['id']}/priority-analysis")
    assert pa.status_code == 200
    assert "human_safety_risk" in pa.json()["factors"]

    # Second nearby issue creates hotspot & duplicate candidate
    r2 = client.post(
        "/api/v1/issues",
        json={
            "title": "Broken road crater near school",
            "description": "Same stretch near Sahid Nagar school gate has deep crater.",
            "category_id": pothole["id"],
            "latitude": 20.2912,
            "longitude": 85.8459,
            "location_label": "Sahid Nagar",
            "ward_name": "Ward 12",
            "is_anonymous": True,
        },
    )
    assert r2.status_code == 201
    issue2 = r2.json()
    assert any(c["id"] == issue1["id"] for c in issue2["duplicate_candidates"])

    # Hotspots
    hs = client.get("/api/v1/intelligence/hotspots").json()
    assert len(hs) >= 1
    assert hs[0]["distinct_issues"] >= 2
    assert hs[0]["recurrence_level"] == "recurring"

    # Operator priority override without reason must fail, with reason succeeds
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    new_prio = "low" if issue1["priority"] != "low" else "critical"
    bad_triage = client.patch(
        f"/api/v1/issues/{issue1['id']}/triage",
        json={"priority": new_prio},
    )
    assert bad_triage.status_code == 400

    good_triage = client.patch(
        f"/api/v1/issues/{issue1['id']}/triage",
        json={"priority": new_prio, "priority_override_reason": "Field inspection confirmed actual impact."},
    )
    assert good_triage.status_code == 200
    assert good_triage.json()["priority"] == new_prio
    assert good_triage.json()["priority_override_reason"] == "Field inspection confirmed actual impact."


def test_emergency_and_sos_lifecycle_with_role_guards(client: TestClient):
    # 1. Citizen submits emergency report (does NOT activate SOS)
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    ecats = client.get("/api/v1/emergency-categories").json()
    flood_cat = next(c for c in ecats if c["code"] == "FLASH_FLOOD")

    emg_res = client.post(
        "/api/v1/emergencies/reports",
        json={
            "title": "Sudden flash flood in Acharya Vihar",
            "description": "Water rising above knee level near substation.",
            "category_id": flood_cat["id"],
            "latitude": 20.2975,
            "longitude": 85.8332,
            "location_label": "Acharya Vihar Square",
            "ward_name": "Ward 28",
            "is_anonymous": False,
        },
    )
    assert emg_res.status_code == 201
    report = emg_res.json()
    assert report["status"] == "submitted"
    assert report["incident_id"] is None

    # Citizen cannot verify report
    cit_verify = client.post(
        f"/api/v1/emergencies/reports/{report['id']}/review",
        json={"decision": "verify", "severity": "critical"},
    )
    assert cit_verify.status_code == 403

    # 2. Operator verifies report -> creates incident
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    op_verify = client.post(
        f"/api/v1/emergencies/reports/{report['id']}/review",
        json={"decision": "verify", "severity": "critical", "notes": "Confirmed via traffic cam."},
    )
    assert op_verify.status_code == 200
    incident = op_verify.json()["incident"]
    assert incident["status"] == "open"

    # 3. Citizen and Department Head CANNOT activate SOS
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    assert (
        client.post(
            f"/api/v1/emergencies/incidents/{incident['id']}/activate-sos",
            json={"reason": "Unauthorized attempt"},
        ).status_code
        == 403
    )

    client.post("/api/v1/demo/select-role", json={"role": "department_head"})
    assert (
        client.post(
            f"/api/v1/emergencies/incidents/{incident['id']}/activate-sos",
            json={"reason": "Unauthorized dept attempt"},
        ).status_code
        == 403
    )

    # 4. Operator activates SOS
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    sos_res = client.post(
        f"/api/v1/emergencies/incidents/{incident['id']}/activate-sos",
        json={"reason": "Multi-department pumping and electrical isolation needed."},
    )
    assert sos_res.status_code == 200
    sos_inc = sos_res.json()
    assert sos_inc["status"] == "sos_active"
    assert sos_inc["active_sos"]["is_active"] is True
    assert len(sos_inc["acknowledgements"]) >= 5

    # 5. Department Head acknowledges & dispatches ranked responder
    client.post("/api/v1/demo/select-role", json={"role": "department_head"})
    depts = client.get("/api/v1/departments").json()
    water_dept = next(d for d in depts if d["code"] == "WATER")

    ack_res = client.post(
        f"/api/v1/emergencies/incidents/{incident['id']}/acknowledge",
        json={"department_id": water_dept["id"], "notes": "Pump crew mobilizing."},
    )
    assert ack_res.status_code == 200
    water_ack = next(a for a in ack_res.json()["acknowledgements"] if a["department_id"] == water_dept["id"])
    assert water_ack["status"] == "acknowledged"

    ranked = client.get(
        f"/api/v1/emergencies/incidents/{incident['id']}/ranked-responders?department_id={water_dept['id']}"
    ).json()
    assert len(ranked) >= 1
    assert ranked[0]["location_is_simulated"] is True

    disp_res = client.post(
        f"/api/v1/emergencies/incidents/{incident['id']}/dispatch",
        json={"department_id": water_dept["id"], "worker_id": ranked[0]["worker_id"], "notes": "Bring dewatering pump."},
    )
    assert disp_res.status_code == 200
    dispatch_id = disp_res.json()["dispatches"][0]["id"]

    # 6. Worker updates emergency dispatch progress
    client.post("/api/v1/demo/select-role", json={"role": "worker"})
    for st in ("acknowledged", "en_route", "on_scene", "completed"):
        p_res = client.post(
            f"/api/v1/emergencies/dispatches/{dispatch_id}/progress",
            json={"status": st, "notes": f"Status {st}"},
        )
        assert p_res.status_code == 200
        assert p_res.json()["status"] == st

    # 7. Operator ends SOS broadcast -> incident remains open (broadcast_ended), NOT closed
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    end_res = client.post(
        f"/api/v1/emergencies/incidents/{incident['id']}/end-sos",
        json={"reason": "Water receding; broadcast ended."},
    )
    assert end_res.status_code == 200
    ended = end_res.json()
    assert ended["status"] == "broadcast_ended"
    assert ended["active_sos"] is None
    assert ended["closed_at"] is None

    # 8. Operator closes incident separately -> event history preserved
    close_res = client.post(
        f"/api/v1/emergencies/incidents/{incident['id']}/close",
        json={"reason": "All crews cleared site."},
    )
    assert close_res.status_code == 200
    closed = close_res.json()
    assert closed["status"] == "closed"
    assert closed["closed_at"] is not None
    assert len(closed["event_history"]) >= 8
