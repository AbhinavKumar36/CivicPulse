from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import inspect
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.session import create_db_engine, get_db
from app.models.domain import DemoPersona
from app.main import create_app
from scripts.seed_database import seed_database


@pytest.fixture()
def fresh_alembic_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "fresh_alembic.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    db_url = f"sqlite:///{db_file}"

    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    get_settings.cache_clear()

    # Run Alembic migrations on a completely fresh database
    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option(
        "script_location", str(Path(__file__).resolve().parents[1] / "migrations")
    )
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    assert {
        "departments",
        "issue_categories",
        "demo_personas",
        "demo_sessions",
        "staff_profiles",
        "issues",
        "issue_reports",
        "issue_evidence",
        "issue_assignments",
        "notifications",
        "audit_events",
        "emergency_categories",
        "emergency_reports",
        "emergency_incidents",
        "sos_activations",
        "department_acknowledgements",
        "responder_dispatches",
        "emergency_event_history",
    }.issubset(tables)

    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    with TestingSessionLocal() as db:
        first_seed = seed_database(db)
        assert first_seed["departments"] == 5
        assert first_seed["emergency_categories"] == 5
        second_seed = seed_database(db)
        assert all(v == 0 for v in second_seed.values())

        # Create a second worker persona for cross-worker ownership tests
        roads_dept_id = db.query(DemoPersona).filter_by(role="worker").first().department_id
        second_worker_persona = DemoPersona(
            role="worker",
            display_name="Demo Field Worker (Roads Crew B)",
            handle="demo.worker.roads.b",
            department_id=roads_dept_id,
            ward_name="Zone 2",
            is_active=True,
            is_demo_seed=True,
        )
        db.add(second_worker_persona)
        db.commit()

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()


def test_role_authority_boundaries(fresh_alembic_client: TestClient):
    client = fresh_alembic_client

    # 1. Citizen submits issue
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    cats = client.get("/api/v1/categories").json()
    pothole = next(c for c in cats if c["code"] == "POTHOLE")
    issue = client.post(
        "/api/v1/issues",
        json={
            "title": "Blocked culvert near Market Building",
            "description": "Overflowing water across main pedestrian crossing.",
            "category_id": pothole["id"],
            "latitude": 20.2683,
            "longitude": 85.8436,
            "location_label": "Unit 2 Market Building",
            "ward_name": "Ward 40",
            "is_anonymous": False,
        },
    ).json()

    # Citizen cannot triage or alter priority
    assert (
        client.patch(
            f"/api/v1/issues/{issue['id']}/triage",
            json={"priority": "critical", "priority_override_reason": "Citizen override"},
        ).status_code
        == 403
    )

    # Worker cannot alter issue priority
    client.post("/api/v1/demo/select-role", json={"role": "worker"})
    assert (
        client.patch(
            f"/api/v1/issues/{issue['id']}/triage",
            json={"priority": "low", "priority_override_reason": "Worker override"},
        ).status_code
        == 403
    )

    # Operator triages and assigns to ROADS
    client.post("/api/v1/demo/select-role", json={"role": "operator"})
    depts = client.get("/api/v1/departments").json()
    roads = next(d for d in depts if d["code"] == "ROADS")
    triaged = client.patch(
        f"/api/v1/issues/{issue['id']}/triage",
        json={"department_id": roads["id"], "notes": "Dispatching Roads"},
    ).json()
    assignment_id = triaged["assignments"][0]["id"]

    # Citizen cannot assign workers
    client.post("/api/v1/demo/select-role", json={"role": "citizen"})
    workers = client.get(f"/api/v1/staff?department_id={roads['id']}&staff_role=worker").json()
    crew_a = next(w for w in workers if "Crew A" in w["name"])
    assert (
        client.post(
            f"/api/v1/assignments/{assignment_id}/assign-worker",
            json={"worker_id": crew_a["id"]},
        ).status_code
        == 403
    )

    # Department Head assigns Crew A
    client.post("/api/v1/demo/select-role", json={"role": "department_head"})
    assert (
        client.post(
            f"/api/v1/assignments/{assignment_id}/assign-worker",
            json={"worker_id": crew_a["id"]},
        ).status_code
        == 200
    )

    # Second worker persona CANNOT update Crew A's task
    roles = client.get("/api/v1/demo/roles").json()
    worker_b_persona = next(r for r in roles if r["handle"] == "demo.worker.roads.b")
    client.post("/api/v1/demo/select-role", json={"persona_id": worker_b_persona["id"]})
    assert (
        client.post(
            f"/api/v1/assignments/{assignment_id}/progress",
            json={"status": "acknowledged"},
        ).status_code
        == 403
    )

    # Crew A persona CAN update their own task
    worker_a_persona = next(r for r in roles if r["handle"] == "demo.worker.roads")
    client.post("/api/v1/demo/select-role", json={"persona_id": worker_a_persona["id"]})
    assert (
        client.post(
            f"/api/v1/assignments/{assignment_id}/progress",
            json={"status": "acknowledged"},
        ).status_code
        == 200
    )
