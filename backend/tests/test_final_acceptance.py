import base64
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.database.session import create_db_engine, get_db
from app.main import create_app
from app.models.domain import DemoPersona
from scripts.seed_database import seed_database


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "acceptance.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    db_url = f"sqlite:///{db_file}"

    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    get_settings.cache_clear()

    alembic_cfg = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    alembic_cfg.set_main_option(
        "script_location", str(Path(__file__).resolve().parents[1] / "migrations")
    )
    command.upgrade(alembic_cfg, "head")

    engine = create_db_engine(db_url)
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
        seed_database(db)
        # Second citizen persona for Step B
        db.add(
            DemoPersona(
                role="citizen",
                display_name="Demo Citizen 2 (Patia)",
                handle="demo.citizen.2",
                ward_name="W3 - North Zone",
                is_active=True,
                is_demo_seed=True,
            )
        )
        db.commit()

    app = create_app()
    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()


def test_complete_a_through_k_workflow_and_multi_client_websockets(client: TestClient):
    sample_png = base64.b64encode(b"acceptance-test-png").decode("ascii")

    # Connect two WebSocket clients simultaneously
    with client.websocket_connect("/ws") as ws1, client.websocket_connect("/ws") as ws2:
        assert ws1.receive_json()["event"] == "ws.connected"
        assert ws2.receive_json()["event"] == "ws.connected"

        # A. Citizen 1 creates a report with location and evidence
        roles = client.get("/api/v1/demo/roles").json()
        citizen1 = next(r for r in roles if r["handle"] == "demo.citizen")
        citizen2 = next(r for r in roles if r["handle"] == "demo.citizen.2")
        client.post("/api/v1/demo/select-role", json={"persona_id": citizen1["id"]})

        cats = client.get("/api/v1/categories").json()
        pothole = next(c for c in cats if c["code"] == "POTHOLE")

        created = client.post(
            "/api/v1/issues",
            json={
                "title": "Major road cave-in near Sahid Nagar",
                "description": "Urgent collapse risk near bus bay.",
                "category_id": pothole["id"],
                "latitude": 20.2905,
                "longitude": 85.8452,
                "location_label": "Sahid Nagar Bus Bay",
                "ward_name": "",
                "is_anonymous": False,
                "evidence": {
                    "file_name": "cavein.png",
                    "mime_type": "image/png",
                    "content_base64": sample_png,
                    "caption": "Citizen photo",
                },
            },
        )
        assert created.status_code == 201
        issue = created.json()
        assert issue["evidence_count"] == 1
        assert issue["priority_score"] is not None

        # Both WS clients receive issue.created + notification.created
        ev1 = ws1.receive_json()
        ev2 = ws2.receive_json()
        assert ev1["event"] == "issue.created"
        assert ev2["event"] == "issue.created"
        assert ws1.receive_json()["event"] == "notification.created"
        assert ws2.receive_json()["event"] == "notification.created"

        # B. Citizen 2 supports that issue
        client.post("/api/v1/demo/select-role", json={"persona_id": citizen2["id"]})
        sup = client.post(f"/api/v1/issues/{issue['id']}/support")
        assert sup.status_code == 200
        assert sup.json()["community_support_count"] == 1
        assert sup.json()["independent_report_count"] == 1
        assert ws1.receive_json()["event"] == "issue.updated"
        assert ws2.receive_json()["event"] == "issue.updated"

        # Disconnect ws1; ws2 must continue receiving events cleanly
        ws1.close()

        # C. Operator reviews report, checks priority, and assigns department
        client.post("/api/v1/demo/select-role", json={"role": "operator"})
        depts = client.get("/api/v1/departments").json()
        roads = next(d for d in depts if d["code"] == "ROADS")
        triaged = client.patch(
            f"/api/v1/issues/{issue['id']}/triage",
            json={"department_id": roads["id"], "notes": "Dispatch Roads crew"},
        )
        assert triaged.status_code == 200
        assignment_id = triaged.json()["assignments"][0]["id"]
        assert ws2.receive_json()["event"] == "issue.updated"
        assert ws2.receive_json()["event"] == "issue.assigned"
        assert ws2.receive_json()["event"] == "notification.created"

        # D. Department Head allocates field worker
        client.post("/api/v1/demo/select-role", json={"role": "department_head"})
        workers = client.get(f"/api/v1/staff?department_id={roads['id']}&staff_role=worker").json()
        crew_a = next(w for w in workers if "Crew A" in w["name"])
        alloc = client.post(
            f"/api/v1/assignments/{assignment_id}/assign-worker",
            json={"worker_id": crew_a["id"]},
        )
        assert alloc.status_code == 200
        assert ws2.receive_json()["event"] == "issue.assigned"
        assert ws2.receive_json()["event"] == "notification.created"

        # E. Worker completes task with evidence
        client.post("/api/v1/demo/select-role", json={"role": "worker"})
        comp = client.post(
            f"/api/v1/assignments/{assignment_id}/progress",
            json={
                "status": "completed",
                "notes": "Repaired and barricades removed.",
                "evidence": {
                    "file_name": "done.png",
                    "mime_type": "image/png",
                    "content_base64": sample_png,
                    "evidence_type": "completion_proof",
                },
            },
        )
        assert comp.status_code == 200
        assert comp.json()["status"] == "completed"
        assert ws2.receive_json()["event"] == "assignment.progress_updated"
        assert ws2.receive_json()["event"] == "issue.updated"
        assert ws2.receive_json()["event"] == "notification.created"

        # F. Citizen submits emergency report
        client.post("/api/v1/demo/select-role", json={"persona_id": citizen1["id"]})
        ecats = client.get("/api/v1/emergency-categories").json()
        emg_rep = client.post(
            "/api/v1/emergencies/reports",
            json={
                "title": "Transformer fire & flooding in Unit 3",
                "description": "Sparks near flooded feeder pillar.",
                "category_id": ecats[0]["id"],
                "latitude": 20.2730,
                "longitude": 85.8390,
                "location_label": "Unit 3 Main Road",
                "ward_name": "",
                "is_anonymous": False,
            },
        )
        assert emg_rep.status_code == 201
        report_id = emg_rep.json()["id"]

        # G. Operator verifies it and activates SOS
        client.post("/api/v1/demo/select-role", json={"role": "operator"})
        verified = client.post(
            f"/api/v1/emergencies/reports/{report_id}/review",
            json={"decision": "verify", "severity": "critical"},
        )
        assert verified.status_code == 200
        incident_id = verified.json()["incident"]["id"]

        sos = client.post(
            f"/api/v1/emergencies/incidents/{incident_id}/activate-sos",
            json={"reason": "Multi-department emergency response required."},
        )
        assert sos.status_code == 200
        assert sos.json()["status"] == "sos_active"
        assert ws2.receive_json()["event"] == "sos.activated"
        assert ws2.receive_json()["event"] == "notification.created"

        # H. All departments receive notifications and acknowledge
        dept_notifs = client.get("/api/v1/notifications?role=department_head").json()
        assert any("SOS ACTIVATED" in n["title"] for n in dept_notifs)
        client.post("/api/v1/demo/select-role", json={"role": "department_head"})
        for dept in depts:
            ack = client.post(
                f"/api/v1/emergencies/incidents/{incident_id}/acknowledge",
                json={"department_id": dept["id"], "notes": f"{dept['code']} acknowledged"},
            )
            assert ack.status_code == 200
            assert ws2.receive_json()["event"] == "department.acknowledged"
            assert ws2.receive_json()["event"] == "notification.created"

        # I. Department head dispatches a responder
        disp = client.post(
            f"/api/v1/emergencies/incidents/{incident_id}/dispatch",
            json={"department_id": roads["id"], "worker_id": crew_a["id"], "notes": "Cordon road"},
        )
        assert disp.status_code == 200
        dispatch_id = disp.json()["dispatches"][0]["id"]
        assert ws2.receive_json()["event"] == "responder.dispatched"
        assert ws2.receive_json()["event"] == "notification.created"

        # J. Worker updates emergency progress
        client.post("/api/v1/demo/select-role", json={"role": "worker"})
        for st in ("acknowledged", "en_route", "on_scene", "completed"):
            assert (
                client.post(
                    f"/api/v1/emergencies/dispatches/{dispatch_id}/progress",
                    json={"status": st},
                ).status_code
                == 200
            )

        # K. Operator ends SOS broadcast and closes incident separately
        client.post("/api/v1/demo/select-role", json={"role": "operator"})
        ended = client.post(
            f"/api/v1/emergencies/incidents/{incident_id}/end-sos",
            json={"reason": "Hazard stabilized"},
        )
        assert ended.status_code == 200
        assert ended.json()["status"] == "broadcast_ended"
        assert ended.json()["closed_at"] is None
        assert ws2.receive_json()["event"] == "sos.broadcast_ended"

        closed = client.post(
            f"/api/v1/emergencies/incidents/{incident_id}/close",
            json={"reason": "Final cleanup verified"},
        )
        assert closed.status_code == 200
        assert closed.json()["status"] == "closed"
        assert closed.json()["closed_at"] is not None
