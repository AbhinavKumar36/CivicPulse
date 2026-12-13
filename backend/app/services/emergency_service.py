from datetime import datetime, timezone
import json

from fastapi import HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session, selectinload

from app.models.domain import (
    DemoPersona,
    Department,
    DepartmentAcknowledgement,
    EmergencyCategory,
    EmergencyEventHistory,
    EmergencyIncident,
    EmergencyReport,
    Notification,
    ResponderDispatch,
    SosActivation,
    StaffProfile,
)
from app.schemas.emergency import (
    DepartmentAckOut,
    DepartmentAckRequest,
    DispatchResponderRequest,
    EmergencyEventOut,
    EmergencyIncidentOut,
    EmergencyReportCreate,
    EmergencyReportOut,
    EmergencyReportReviewRequest,
    ResponderDispatchOut,
    ResponderProgressRequest,
    SosActionRequest,
    SosActivationOut,
)
from app.services import ward_service
from app.services.civic_service import _save_evidence_file
from app.services.intelligence_service import rank_responders_for_incident
from app.websockets.manager import broadcast_event_sync


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _log_emergency_event(
    db: Session,
    *,
    action: str,
    summary: str,
    actor: DemoPersona | None,
    incident_id: str | None = None,
    report_id: str | None = None,
    details: dict | None = None,
) -> None:
    db.add(
        EmergencyEventHistory(
            incident_id=incident_id,
            report_id=report_id,
            action=action,
            actor_persona_id=actor.id if actor else None,
            actor_role=actor.role if actor else "system",
            summary=summary[:255],
            details_json=json.dumps(details or {}),
        )
    )


def _notify(
    db: Session,
    *,
    recipient_role: str,
    recipient_persona_id: str | None = None,
    title: str,
    message: str,
) -> None:
    db.add(
        Notification(
            recipient_role=recipient_role,
            recipient_persona_id=recipient_persona_id,
            title=title[:160],
            message=message,
            is_read=False,
        )
    )


def _require_operator(actor: DemoPersona | None) -> DemoPersona:
    if not actor or actor.role != "operator":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an authorized Central Operator may perform this emergency/SOS action.",
        )
    return actor


def _to_report_out(r: EmergencyReport) -> EmergencyReportOut:
    return EmergencyReportOut(
        id=r.id,
        reference_code=r.reference_code,
        category_id=r.category_id,
        category_name=r.category.name if r.category else "Unknown",
        is_anonymous=r.is_anonymous,
        title=r.title,
        description=r.description,
        latitude=r.latitude,
        longitude=r.longitude,
        location_label=r.location_label,
        ward_name=r.ward_name,
        evidence_url=r.evidence_url,
        status=r.status,
        incident_id=r.incident_id,
        operator_notes=r.operator_notes,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


def _to_incident_out(db: Session, inc: EmergencyIncident) -> EmergencyIncidentOut:
    active_sos = next((s for s in inc.sos_activations if s.is_active), None)
    history = db.scalars(
        select(EmergencyEventHistory)
        .where(EmergencyEventHistory.incident_id == inc.id)
        .order_by(desc(EmergencyEventHistory.created_at))
    ).all()

    return EmergencyIncidentOut(
        id=inc.id,
        reference_code=inc.reference_code,
        title=inc.title,
        description=inc.description,
        category_id=inc.category_id,
        category_name=inc.category.name if inc.category else "Unknown",
        severity=inc.severity,
        status=inc.status,
        latitude=inc.latitude,
        longitude=inc.longitude,
        location_label=inc.location_label,
        ward_name=inc.ward_name,
        closed_at=inc.closed_at,
        created_at=inc.created_at,
        updated_at=inc.updated_at,
        active_sos=SosActivationOut.model_validate(active_sos) if active_sos else None,
        acknowledgements=[
            DepartmentAckOut(
                id=a.id,
                incident_id=a.incident_id,
                department_id=a.department_id,
                department_name=a.department.name if a.department else "",
                status=a.status,
                notes=a.notes,
                acknowledged_at=a.acknowledged_at,
                created_at=a.created_at,
            )
            for a in inc.acknowledgements
        ],
        dispatches=[
            ResponderDispatchOut(
                id=d.id,
                incident_id=d.incident_id,
                department_id=d.department_id,
                department_name=d.department.name if d.department else "",
                worker_id=d.worker_id,
                worker_name=d.worker.name if d.worker else "",
                status=d.status,
                match_score=d.match_score,
                notes=d.notes,
                acknowledged_at=d.acknowledged_at,
                arrived_at=d.arrived_at,
                completed_at=d.completed_at,
                created_at=d.created_at,
                updated_at=d.updated_at,
            )
            for d in inc.dispatches
        ],
        event_history=[EmergencyEventOut.model_validate(h) for h in history],
    )


def create_emergency_report(
    db: Session, payload: EmergencyReportCreate, actor: DemoPersona | None
) -> EmergencyReportOut:
    cat = db.get(EmergencyCategory, payload.category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency category not found.")

    count = len(db.scalars(select(EmergencyReport.id)).all())
    ref = f"EMG-2026-{count + 1:04d}"

    evidence_url = ""
    if payload.evidence:
        evidence_url = _save_evidence_file(ref, payload.evidence)

    report = EmergencyReport(
        reference_code=ref,
        category_id=cat.id,
        reporter_persona_id=None if payload.is_anonymous else (actor.id if actor else None),
        is_anonymous=payload.is_anonymous,
        title=payload.title.strip(),
        description=payload.description.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label.strip(),
        ward_name=ward_service.find_ward_for_coordinates(payload.latitude, payload.longitude) or payload.ward_name.strip(),
        evidence_url=evidence_url,
        status="submitted",
    )
    db.add(report)
    db.flush()

    _log_emergency_event(
        db,
        report_id=report.id,
        action="emergency_report.submitted",
        actor=None if payload.is_anonymous else actor,
        summary=f"Emergency report {ref} submitted ({cat.name}). SOS not activated.",
    )
    _notify(
        db,
        recipient_role="operator",
        title=f"Incoming Emergency Report: {ref}",
        message=f"{report.title} ({cat.name}) requires operator verification.",
    )
    db.commit()

    loaded = db.scalar(
        select(EmergencyReport)
        .options(selectinload(EmergencyReport.category))
        .where(EmergencyReport.id == report.id)
    )
    return _to_report_out(loaded)


def list_emergency_reports(db: Session) -> list[EmergencyReportOut]:
    rows = db.scalars(
        select(EmergencyReport)
        .options(selectinload(EmergencyReport.category))
        .order_by(desc(EmergencyReport.created_at))
    ).all()
    return [_to_report_out(r) for r in rows]


def review_emergency_report(
    db: Session, report_id: str, payload: EmergencyReportReviewRequest, actor: DemoPersona | None
) -> dict:
    operator = _require_operator(actor)
    report = db.scalar(
        select(EmergencyReport)
        .options(selectinload(EmergencyReport.category))
        .where(EmergencyReport.id == report_id)
    )
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency report not found.")

    if payload.decision == "reject":
        report.status = "rejected"
        report.operator_notes = payload.notes.strip()
        _log_emergency_event(
            db,
            report_id=report.id,
            action="emergency_report.rejected",
            actor=operator,
            summary=f"Operator rejected emergency report {report.reference_code}.",
            details={"notes": payload.notes},
        )
        db.commit()
        return {"report": _to_report_out(report), "incident": None}

    # Verify and create emergency incident
    inc_count = len(db.scalars(select(EmergencyIncident.id)).all())
    inc_ref = f"INC-2026-{inc_count + 1:04d}"
    incident = EmergencyIncident(
        reference_code=inc_ref,
        title=report.title,
        description=report.description,
        category_id=report.category_id,
        severity=payload.severity,
        status="open",
        latitude=report.latitude,
        longitude=report.longitude,
        location_label=report.location_label,
        ward_name=report.ward_name,
        created_by_persona_id=operator.id,
    )
    db.add(incident)
    db.flush()

    report.status = "verified"
    report.incident_id = incident.id
    report.operator_notes = payload.notes.strip()

    _log_emergency_event(
        db,
        incident_id=incident.id,
        report_id=report.id,
        action="emergency_incident.verified",
        actor=operator,
        summary=f"Operator verified {report.reference_code} and created incident {inc_ref} (severity={payload.severity}).",
        details={"notes": payload.notes},
    )
    db.commit()
    return {
        "report": _to_report_out(report),
        "incident": get_incident_detail(db, incident.id),
    }


def list_incidents(db: Session) -> list[EmergencyIncidentOut]:
    rows = db.scalars(
        select(EmergencyIncident)
        .options(
            selectinload(EmergencyIncident.category),
            selectinload(EmergencyIncident.sos_activations),
            selectinload(EmergencyIncident.acknowledgements).selectinload(DepartmentAcknowledgement.department),
            selectinload(EmergencyIncident.dispatches).selectinload(ResponderDispatch.department),
            selectinload(EmergencyIncident.dispatches).selectinload(ResponderDispatch.worker),
        )
        .order_by(desc(EmergencyIncident.created_at))
    ).all()
    return [_to_incident_out(db, inc) for inc in rows]


def get_incident_detail(db: Session, incident_id: str) -> EmergencyIncidentOut:
    inc = db.scalar(
        select(EmergencyIncident)
        .options(
            selectinload(EmergencyIncident.category),
            selectinload(EmergencyIncident.sos_activations),
            selectinload(EmergencyIncident.acknowledgements).selectinload(DepartmentAcknowledgement.department),
            selectinload(EmergencyIncident.dispatches).selectinload(ResponderDispatch.department),
            selectinload(EmergencyIncident.dispatches).selectinload(ResponderDispatch.worker),
        )
        .where(EmergencyIncident.id == incident_id)
    )
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")
    return _to_incident_out(db, inc)


def activate_sos(
    db: Session, incident_id: str, payload: SosActionRequest, actor: DemoPersona | None
) -> EmergencyIncidentOut:
    operator = _require_operator(actor)
    inc = db.scalar(
        select(EmergencyIncident)
        .options(selectinload(EmergencyIncident.sos_activations))
        .where(EmergencyIncident.id == incident_id)
    )
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")
    if inc.status == "closed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot activate SOS on a closed incident.")

    if any(s.is_active for s in inc.sos_activations):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="SOS is already active for this incident.")

    db.add(
        SosActivation(
            incident_id=inc.id,
            activated_by_persona_id=operator.id,
            is_active=True,
            activation_reason=payload.reason.strip(),
        )
    )
    inc.status = "sos_active"

    # Create pending department acknowledgements & persistent notifications for every department
    departments = db.scalars(select(Department)).all()
    for dept in departments:
        existing_ack = db.scalar(
            select(DepartmentAcknowledgement).where(
                DepartmentAcknowledgement.incident_id == inc.id,
                DepartmentAcknowledgement.department_id == dept.id,
            )
        )
        if not existing_ack:
            db.add(
                DepartmentAcknowledgement(
                    incident_id=inc.id,
                    department_id=dept.id,
                    status="pending",
                )
            )
        _notify(
            db,
            recipient_role="department_head",
            title=f"SOS ACTIVATED: {inc.reference_code} ({dept.code})",
            message=f"{inc.title} at {inc.location_label}. Reason: {payload.reason.strip()}",
        )

    _log_emergency_event(
        db,
        incident_id=inc.id,
        action="sos.activated",
        actor=operator,
        summary=f"Operator activated official SOS broadcast for {inc.reference_code}: {payload.reason.strip()}",
    )
    db.commit()
    db.expire_all()
    broadcast_event_sync("sos.activated", {"incident_id": inc.id, "reference_code": inc.reference_code})
    broadcast_event_sync("notification.created", {"role": "department_head"})
    return get_incident_detail(db, inc.id)


def end_sos_broadcast(
    db: Session, incident_id: str, payload: SosActionRequest, actor: DemoPersona | None
) -> EmergencyIncidentOut:
    operator = _require_operator(actor)
    inc = db.scalar(
        select(EmergencyIncident)
        .options(selectinload(EmergencyIncident.sos_activations))
        .where(EmergencyIncident.id == incident_id)
    )
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")

    active = next((s for s in inc.sos_activations if s.is_active), None)
    if not active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active SOS broadcast to end.")

    active.is_active = False
    active.ended_by_persona_id = operator.id
    active.end_reason = payload.reason.strip()
    active.ended_at = _utc_now()
    # Ending broadcast does NOT close the incident
    inc.status = "broadcast_ended"

    _log_emergency_event(
        db,
        incident_id=inc.id,
        action="sos.broadcast_ended",
        actor=operator,
        summary=f"Operator ended SOS broadcast for {inc.reference_code} (incident remains open). Reason: {payload.reason.strip()}",
    )
    db.commit()
    db.expire_all()
    broadcast_event_sync("sos.broadcast_ended", {"incident_id": inc.id, "reference_code": inc.reference_code})
    return get_incident_detail(db, inc.id)


def close_incident(
    db: Session, incident_id: str, payload: SosActionRequest, actor: DemoPersona | None
) -> EmergencyIncidentOut:
    operator = _require_operator(actor)
    inc = db.scalar(
        select(EmergencyIncident)
        .options(selectinload(EmergencyIncident.sos_activations))
        .where(EmergencyIncident.id == incident_id)
    )
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")
    if any(s.is_active for s in inc.sos_activations):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End the active SOS broadcast before closing the incident.",
        )

    inc.status = "closed"
    inc.closed_at = _utc_now()
    _log_emergency_event(
        db,
        incident_id=inc.id,
        action="emergency_incident.closed",
        actor=operator,
        summary=f"Operator closed incident {inc.reference_code}: {payload.reason.strip()}",
    )
    db.commit()
    db.expire_all()
    return get_incident_detail(db, inc.id)


def acknowledge_department_incident(
    db: Session, incident_id: str, payload: DepartmentAckRequest, actor: DemoPersona | None
) -> EmergencyIncidentOut:
    if not actor or actor.role not in ("department_head", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Department Head or Operator may acknowledge emergency incidents.",
        )
    ack = db.scalar(
        select(DepartmentAcknowledgement).where(
            DepartmentAcknowledgement.incident_id == incident_id,
            DepartmentAcknowledgement.department_id == payload.department_id,
        )
    )
    if not ack:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department acknowledgement record not found.")

    ack.status = "acknowledged"
    ack.notes = payload.notes.strip()
    ack.acknowledged_by_persona_id = actor.id if actor else None
    ack.acknowledged_at = _utc_now()

    dept = db.get(Department, payload.department_id)
    _log_emergency_event(
        db,
        incident_id=incident_id,
        action="department.acknowledged",
        actor=actor,
        summary=f"{dept.name if dept else 'Department'} acknowledged emergency incident.",
        details={"notes": payload.notes},
    )
    _notify(
        db,
        recipient_role="operator",
        title=f"Dept Acknowledged SOS ({dept.code if dept else ''})",
        message=f"{dept.name if dept else 'Department'} acknowledged incident.",
    )
    db.commit()
    db.expire_all()
    broadcast_event_sync("department.acknowledged", {"incident_id": incident_id, "department_id": payload.department_id})
    broadcast_event_sync("notification.created", {"role": "operator"})
    return get_incident_detail(db, incident_id)


def dispatch_responder(
    db: Session, incident_id: str, payload: DispatchResponderRequest, actor: DemoPersona | None
) -> EmergencyIncidentOut:
    if not actor or actor.role not in ("department_head", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Department Head or Operator may dispatch responders.",
        )
    inc = db.get(EmergencyIncident, incident_id)
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")
    if inc.status == "closed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot dispatch to a closed incident.")

    worker = db.get(StaffProfile, payload.worker_id)
    if not worker or worker.department_id != payload.department_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Worker does not belong to department.")

    existing_active = db.scalar(
        select(ResponderDispatch).where(
            ResponderDispatch.incident_id == inc.id,
            ResponderDispatch.worker_id == worker.id,
            ResponderDispatch.status.in_(["dispatched", "acknowledged", "en_route", "on_scene"]),
        )
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{worker.name} is already actively dispatched to {inc.reference_code}.",
        )

    ranked = rank_responders_for_incident(db, inc, department_id=payload.department_id)
    score = next((r["match_score"] for r in ranked if r["worker_id"] == worker.id), 0.0)

    db.add(
        ResponderDispatch(
            incident_id=inc.id,
            department_id=payload.department_id,
            worker_id=worker.id,
            assigned_by_persona_id=actor.id if actor else None,
            status="dispatched",
            match_score=score,
            notes=payload.notes.strip(),
        )
    )
    _log_emergency_event(
        db,
        incident_id=inc.id,
        action="responder.dispatched",
        actor=actor,
        summary=f"Dispatched {worker.name} (match score {score}) to {inc.reference_code}.",
    )
    _notify(
        db,
        recipient_role="worker",
        recipient_persona_id=worker.persona_id,
        title=f"EMERGENCY DISPATCH: {inc.reference_code}",
        message=f"Respond to {inc.title} at {inc.location_label}.",
    )
    db.commit()
    db.expire_all()
    broadcast_event_sync("responder.dispatched", {"incident_id": inc.id, "worker_id": worker.id})
    broadcast_event_sync("notification.created", {"role": "worker"})
    return get_incident_detail(db, inc.id)


def list_responder_dispatches(db: Session, worker_id: str | None = None) -> list[dict]:
    stmt = (
        select(ResponderDispatch)
        .options(
            selectinload(ResponderDispatch.incident).selectinload(EmergencyIncident.category),
            selectinload(ResponderDispatch.department),
            selectinload(ResponderDispatch.worker),
        )
        .order_by(desc(ResponderDispatch.created_at))
    )
    if worker_id:
        stmt = stmt.where(ResponderDispatch.worker_id == worker_id)

    rows = db.scalars(stmt).all()
    return [
        {
            "id": d.id,
            "incident_id": d.incident_id,
            "incident_reference_code": d.incident.reference_code,
            "incident_title": d.incident.title,
            "incident_severity": d.incident.severity,
            "incident_status": d.incident.status,
            "incident_location_label": d.incident.location_label,
            "incident_latitude": d.incident.latitude,
            "incident_longitude": d.incident.longitude,
            "category_name": d.incident.category.name if d.incident.category else "",
            "department_id": d.department_id,
            "department_name": d.department.name if d.department else "",
            "worker_id": d.worker_id,
            "worker_name": d.worker.name if d.worker else "",
            "status": d.status,
            "match_score": d.match_score,
            "notes": d.notes,
            "created_at": d.created_at,
        }
        for d in rows
    ]


def update_responder_progress(
    db: Session, dispatch_id: str, payload: ResponderProgressRequest, actor: DemoPersona | None
) -> dict:
    if not actor or actor.role not in ("worker", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an assigned Field Worker or Operator may update responder progress.",
        )
    dispatch = db.scalar(
        select(ResponderDispatch)
        .options(selectinload(ResponderDispatch.incident), selectinload(ResponderDispatch.worker))
        .where(ResponderDispatch.id == dispatch_id)
    )
    if not dispatch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispatch record not found.")
    if actor.role == "worker":
        if dispatch.worker and dispatch.worker.persona_id is not None and dispatch.worker.persona_id != actor.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Field Workers may only update their own emergency dispatches.",
            )

    now = _utc_now()
    dispatch.status = payload.status
    if payload.notes:
        dispatch.notes = payload.notes.strip()

    if payload.status == "acknowledged":
        dispatch.acknowledged_at = dispatch.acknowledged_at or now
    elif payload.status == "on_scene":
        dispatch.acknowledged_at = dispatch.acknowledged_at or now
        dispatch.arrived_at = dispatch.arrived_at or now
    elif payload.status == "completed":
        dispatch.acknowledged_at = dispatch.acknowledged_at or now
        dispatch.completed_at = now

    _log_emergency_event(
        db,
        incident_id=dispatch.incident_id,
        action=f"responder.{payload.status}",
        actor=actor,
        summary=f"Responder {dispatch.worker.name if dispatch.worker else ''} updated status to {payload.status}.",
        details={"notes": payload.notes},
    )
    _notify(
        db,
        recipient_role="operator",
        title=f"Responder {payload.status.replace('_', ' ').title()}: {dispatch.incident.reference_code}",
        message=f"{dispatch.worker.name if dispatch.worker else 'Crew'} is {payload.status.replace('_', ' ')}.",
    )
    db.commit()
    return {"id": dispatch.id, "status": dispatch.status, "incident_id": dispatch.incident_id}
