import base64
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
    db_file = tmp_path / "test_civic_pulse.db"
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
        # Verify repeatable seed
        second_run = seed_database(db)
        assert all(v == 0 for v in second_run.values())

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()


def test_health_and_demo_roles(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert body["demo_mode"] is True

    roles_res = client.get("/api/v1/demo/roles")
    assert roles_res.status_code == 200
    roles = roles_res.json()
    assert len(roles) == 4
    assert {r["role"] for r in roles} == {"citizen", "operator", "department_head", "worker"}

    # Switch to operator
    switch_res = client.post("/api/v1/demo/select-role", json={"role": "operator"})
    assert switch_res.status_code == 200
    assert switch_res.json()["active_persona"]["role"] == "operator"

    ctx_res = client.get("/api/v1/demo/current-context")
    assert ctx_res.status_code == 200
    assert ctx_res.json()["active_persona"]["role"] == "operator"


def test_end_to_end_citizen_to_worker_workflow(client: TestClient):
    # 1. Switch to citizen
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})

    categories = client.get("/api/v1/categories").json()
    pothole_cat = next(c for c in categories if c["code"] == "POTHOLE")

    # 2. Submit citizen report with evidence
    sample_png = base64.b64encode(b"fake-png-bytes").decode("ascii")
    create_res = client.post(
        "/api/v1/issues",
        json={
            "title": "Deep pothole near Sahid Nagar Square",
            "description": "Large pothole causing two-wheeler skids near the bus stop.",
            "category_id": pothole_cat["id"],
            "latitude": 20.2905,
            "longitude": 85.8452,
            "location_label": "Sahid Nagar Square, Bhubaneswar",
            "ward_name": "Ward 12",
            "is_anonymous": False,
            "evidence": {
                "file_name": "pothole.png",
                "mime_type": "image/png",
                "content_base64": sample_png,
                "caption": "Morning photo",
            },
        },
    )
    assert create_res.status_code == 201
    issue = create_res.json()
    assert issue["status"] == "reported"
    assert issue["evidence_count"] == 1
    assert len(issue["audit_events"]) == 1

    # 3. Submit a nearby second report -> should appear as duplicate candidate
    second_res = client.post(
        "/api/v1/issues",
        json={
            "title": "Road crater at Sahid Nagar",
            "description": "Same stretch has a deep crater.",
            "category_id": pothole_cat["id"],
            "latitude": 20.2910,
            "longitude": 85.8458,
            "location_label": "Sahid Nagar Main Road",
            "ward_name": "Ward 12",
            "is_anonymous": True,
        },
    )
    assert second_res.status_code == 201
    second_issue = second_res.json()
    assert any(c["id"] == issue["id"] for c in second_issue["duplicate_candidates"])

    # 4. Operator triages and assigns to Roads department
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    depts = client.get("/api/v1/departments").json()
    roads_dept = next(d for d in depts if d["code"] == "ROADS")

    triage_res = client.patch(
        f"/api/v1/issues/{issue['id']}/triage",
        json={
            "priority": "critical",
            "department_id": roads_dept["id"],
            "notes": "Urgent repair required before evening traffic.",
        },
    )
    assert triage_res.status_code == 200
    triaged = triage_res.json()
    assert triaged["priority"] == "critical"
    assert triaged["status"] == "assigned"
    assert triaged["department_id"] == roads_dept["id"]
    assert len(triaged["assignments"]) == 1
    assignment_id = triaged["assignments"][0]["id"]

    # 5. Department Head allocates a field worker
    client.post("/api/v1/demo/select-role", json={"role": "department_head"})
    workers = client.get(
        f"/api/v1/staff?department_id={roads_dept['id']}&staff_role=worker"
    ).json()
    assert len(workers) >= 1
    worker_id = workers[0]["id"]

    alloc_res = client.post(
        f"/api/v1/assignments/{assignment_id}/assign-worker",
        json={"worker_id": worker_id, "notes": "Take cold-mix asphalt patch kit."},
    )
    assert alloc_res.status_code == 200
    assert alloc_res.json()["worker_id"] == worker_id

    # 6. Field Worker acknowledges, starts, and completes with evidence
    client.post("/api/v1/demo/select-role", json={"role": "worker"})
    ack_res = client.post(
        f"/api/v1/assignments/{assignment_id}/progress",
        json={"status": "acknowledged", "notes": "En route to Sahid Nagar."},
    )
    assert ack_res.status_code == 200
    assert ack_res.json()["status"] == "acknowledged"

    prog_res = client.post(
        f"/api/v1/assignments/{assignment_id}/progress",
        json={"status": "in_progress", "notes": "Clearing debris and filling pothole."},
    )
    assert prog_res.status_code == 200
    assert prog_res.json()["status"] == "in_progress"

    comp_res = client.post(
        f"/api/v1/assignments/{assignment_id}/progress",
        json={
            "status": "completed",
            "notes": "Patched and compacted.",
            "evidence": {
                "file_name": "repaired.png",
                "mime_type": "image/png",
                "content_base64": sample_png,
                "caption": "Completed repair",
                "evidence_type": "completion_proof",
            },
        },
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["status"] == "completed"

    # Verify final issue state, evidence count, and audit trail
    final_issue = client.get(f"/api/v1/issues/{issue['id']}").json()
    assert final_issue["status"] == "resolved"
    assert final_issue["evidence_count"] == 2
    assert len(final_issue["audit_events"]) >= 5
