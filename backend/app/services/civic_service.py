import base64
from datetime import datetime, timezone
import json
from pathlib import Path
import uuid

from fastapi import HTTPException, status
from sqlalchemy import desc, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models.domain import (
    AuditEvent,
    DemoPersona,
    DemoSession,
    Department,
    Issue,
    IssueAssignment,
    IssueCategory,
    IssueEvidence,
    IssueReport,
    IssueSupport,
    Notification,
    StaffProfile,
)
from app.services import ward_service
from app.websockets.manager import broadcast_event_sync
from app.schemas.civic import (
    AuditEventOut,
    DemoContextOut,
    DemoPersonaOut,
    DepartmentAssignWorkerRequest,
    EvidenceCreateInput,
    IssueAssignmentOut,
    IssueDetailOut,
    IssueEvidenceOut,
    IssueReportCreate,
    IssueReportOut,
    IssueSummaryOut,
    OperatorTriageUpdate,
    WorkerProgressRequest,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _save_evidence_file(issue_id: str, evidence_input: EvidenceCreateInput) -> str:
    settings = get_settings()
    raw_b64 = evidence_input.content_base64
    if "," in raw_b64 and raw_b64.startswith("data:"):
        raw_b64 = raw_b64.split(",", 1)[1]
    try:
        file_bytes = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid base64 evidence payload.",
        ) from exc

    if len(file_bytes) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evidence file exceeds 5 MB limit.",
        )

    suffix = Path(evidence_input.file_name).suffix.lower()[:10] or ".bin"
    safe_name = f"{issue_id}_{uuid.uuid4().hex[:8]}{suffix}"
    target_path = settings.upload_path / safe_name
    target_path.write_bytes(file_bytes)
    return f"/uploads/{safe_name}"


def _log_audit(
    db: Session,
    *,
    entity_type: str,
    entity_id: str,
    action: str,
    actor: DemoPersona | None,
    summary: str,
    details: dict | None = None,
) -> None:
    db.add(
        AuditEvent(
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            actor_persona_id=actor.id if actor else None,
            actor_role=actor.role if actor else "system",
            summary=summary,
            details_json=json.dumps(details or {}),
        )
    )


def _create_notification(
    db: Session,
    *,
    recipient_role: str | None,
    recipient_persona_id: str | None = None,
    title: str,
    message: str,
    issue_id: str | None = None,
) -> None:
    db.add(
        Notification(
            recipient_persona_id=recipient_persona_id,
            recipient_role=recipient_role,
            title=title,
            message=message,
            issue_id=issue_id,
            is_read=False,
        )
    )


def get_current_context(db: Session) -> DemoContextOut:
    session_row = db.scalar(
        select(DemoSession)
        .options(selectinload(DemoSession.active_persona))
        .where(DemoSession.session_key == "default")
    )
    if session_row and session_row.active_persona:
        return DemoContextOut(active_persona=DemoPersonaOut.model_validate(session_row.active_persona))

    fallback = db.scalar(select(DemoPersona).order_by(DemoPersona.created_at.asc()))
    return DemoContextOut(
        active_persona=DemoPersonaOut.model_validate(fallback) if fallback else None
    )


def select_demo_persona(
    db: Session, persona_id: str | None = None, role: str | None = None
) -> DemoContextOut:
    persona: DemoPersona | None = None
    if persona_id:
        persona = db.get(DemoPersona, persona_id)
    elif role:
        persona = db.scalar(select(DemoPersona).where(DemoPersona.role == role))

    if not persona:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demo persona not found.")

    session_row = db.scalar(select(DemoSession).where(DemoSession.session_key == "default"))
    if session_row:
        session_row.active_persona_id = persona.id
    else:
        db.add(DemoSession(session_key="default", active_persona_id=persona.id))

    db.commit()
    db.refresh(persona)
    return DemoContextOut(active_persona=DemoPersonaOut.model_validate(persona))


def _generate_reference_code(db: Session) -> str:
    existing_count = len(db.scalars(select(Issue.id)).all())
    return f"CP-2026-{existing_count + 1:04d}"


def _to_issue_summary(issue: Issue, active_persona_id: str | None = None) -> IssueSummaryOut:
    community_supports = len(issue.supports) if issue.supports is not None else 0
    independent_reports = len(issue.reports) if issue.reports else 1
    supported_by_me = bool(
        active_persona_id
        and issue.supports
        and any(s.persona_id == active_persona_id for s in issue.supports)
    )
    return IssueSummaryOut(
        id=issue.id,
        reference_code=issue.reference_code,
        title=issue.title,
        description=issue.description,
        category_id=issue.category_id,
        category_name=issue.category.name if issue.category else "Unknown",
        status=issue.status,
        priority=issue.priority,
        priority_score=issue.priority_score,
        priority_explanation=issue.priority_explanation,
        priority_override_reason=issue.priority_override_reason,
        latitude=issue.latitude,
        longitude=issue.longitude,
        location_label=issue.location_label,
        ward_name=issue.ward_name,
        department_id=issue.department_id,
        department_name=issue.department.name if issue.department else None,
        duplicate_of_issue_id=issue.duplicate_of_issue_id,
        is_anonymous=issue.is_anonymous,
        support_count=issue.support_count,
        community_support_count=community_supports,
        independent_report_count=independent_reports,
        supported_by_me=supported_by_me,
        evidence_count=len(issue.evidence_items),
        created_at=issue.created_at,
        updated_at=issue.updated_at,
    )


def create_citizen_issue(
    db: Session, payload: IssueReportCreate, actor: DemoPersona | None
) -> IssueDetailOut:
    category = db.get(IssueCategory, payload.category_id)
    if not category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue category not found.")

    from app.services.intelligence_service import compute_issue_priority

    priority_analysis = compute_issue_priority(
        db,
        category=category,
        title=payload.title.strip(),
        description=payload.description.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        support_count=1,
        evidence_count=1 if payload.evidence else 0,
    )

    detected_ward = ward_service.find_ward_for_coordinates(payload.latitude, payload.longitude)
    ref_code = _generate_reference_code(db)
    issue = Issue(
        reference_code=ref_code,
        title=payload.title.strip(),
        description=payload.description.strip(),
        category_id=category.id,
        status="reported",
        priority=priority_analysis["priority"],
        priority_score=priority_analysis["score"],
        priority_explanation=priority_analysis["explanation"],
        priority_factors_json=json.dumps(priority_analysis["factors"]),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label.strip(),
        ward_name=detected_ward or payload.ward_name.strip(),
        department_id=None,
        created_by_persona_id=None if payload.is_anonymous else (actor.id if actor else None),
        is_anonymous=payload.is_anonymous,
        support_count=1,
    )
    db.add(issue)
    db.flush()

    report = IssueReport(
        issue_id=issue.id,
        reporter_persona_id=None if payload.is_anonymous else (actor.id if actor else None),
        is_anonymous=payload.is_anonymous,
        description=payload.description.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location_label=payload.location_label.strip(),
    )
    db.add(report)

    if payload.evidence:
        file_url = _save_evidence_file(issue.id, payload.evidence)
        db.add(
            IssueEvidence(
                issue_id=issue.id,
                uploaded_by_persona_id=None if payload.is_anonymous else (actor.id if actor else None),
                evidence_type=payload.evidence.evidence_type,
                file_name=payload.evidence.file_name,
                mime_type=payload.evidence.mime_type,
                file_url=file_url,
                caption=payload.evidence.caption,
            )
        )

    _log_audit(
        db,
        entity_type="issue",
        entity_id=issue.id,
        action="issue.reported",
        actor=None if payload.is_anonymous else actor,
        summary=f"Issue {ref_code} reported ({'anonymous' if payload.is_anonymous else 'identified'}).",
        details={"category": category.code, "priority": issue.priority},
    )
    _create_notification(
        db,
        recipient_role="operator",
        title=f"New Civic Report: {ref_code}",
        message=f"{issue.title} ({category.name}) awaiting operator triage.",
        issue_id=issue.id,
    )

    db.commit()
    broadcast_event_sync("issue.created", {"issue_id": issue.id, "reference_code": issue.reference_code})
    broadcast_event_sync("notification.created", {"role": "operator"})
    return get_issue_detail(db, issue.id)


def list_issues(
    db: Session,
    *,
    status_filter: str | None = None,
    priority_filter: str | None = None,
    department_id: str | None = None,
    ward_name: str | None = None,
    mine_persona_id: str | None = None,
    search: str | None = None,
    active_persona_id: str | None = None,
) -> list[IssueSummaryOut]:
    stmt = (
        select(Issue)
        .options(
            selectinload(Issue.category),
            selectinload(Issue.department),
            selectinload(Issue.evidence_items),
            selectinload(Issue.supports),
            selectinload(Issue.reports),
        )
        .order_by(desc(Issue.created_at))
    )
    if status_filter:
        stmt = stmt.where(Issue.status == status_filter)
    if priority_filter:
        stmt = stmt.where(Issue.priority == priority_filter)
    if department_id:
        stmt = stmt.where(Issue.department_id == department_id)
    if ward_name:
        stmt = stmt.where(Issue.ward_name.ilike(f"%{ward_name.strip()}%"))
    if mine_persona_id:
        stmt = stmt.where(Issue.created_by_persona_id == mine_persona_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Issue.title.ilike(term),
                Issue.description.ilike(term),
                Issue.reference_code.ilike(term),
                Issue.location_label.ilike(term),
            )
        )

    issues = db.scalars(stmt).all()
    return [_to_issue_summary(i, active_persona_id=active_persona_id) for i in issues]


def get_issue_detail(
    db: Session, issue_id: str, active_persona_id: str | None = None
) -> IssueDetailOut:
    issue = db.scalar(
        select(Issue)
        .options(
            selectinload(Issue.category),
            selectinload(Issue.department),
            selectinload(Issue.reports),
            selectinload(Issue.supports),
            selectinload(Issue.evidence_items),
            selectinload(Issue.assignments).selectinload(IssueAssignment.department),
            selectinload(Issue.assignments).selectinload(IssueAssignment.worker),
        )
        .where(Issue.id == issue_id)
    )
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    from app.services.intelligence_service import find_duplicate_candidates

    dup_matches = find_duplicate_candidates(db, issue)
    candidate_rows = [m["issue"] for m in dup_matches]

    audit_rows = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.entity_type == "issue", AuditEvent.entity_id == issue.id)
        .order_by(desc(AuditEvent.created_at))
    ).all()

    assignments_out = [
        IssueAssignmentOut(
            id=a.id,
            issue_id=a.issue_id,
            department_id=a.department_id,
            department_name=a.department.name if a.department else None,
            worker_id=a.worker_id,
            worker_name=a.worker.name if a.worker else None,
            status=a.status,
            notes=a.notes,
            acknowledged_at=a.acknowledged_at,
            started_at=a.started_at,
            completed_at=a.completed_at,
            created_at=a.created_at,
            updated_at=a.updated_at,
        )
        for a in issue.assignments
    ]

    base = _to_issue_summary(issue, active_persona_id=active_persona_id)
    return IssueDetailOut(
        **base.model_dump(),
        reports=[IssueReportOut.model_validate(r) for r in issue.reports],
        evidence_items=[IssueEvidenceOut.model_validate(e) for e in issue.evidence_items],
        assignments=assignments_out,
        duplicate_candidates=[_to_issue_summary(c) for c in candidate_rows],
        audit_events=[AuditEventOut.model_validate(ev) for ev in audit_rows],
    )


def triage_issue(
    db: Session, issue_id: str, payload: OperatorTriageUpdate, actor: DemoPersona | None
) -> IssueDetailOut:
    if not actor or actor.role != "operator":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Central Operator may triage issues, alter priority, or dispatch departments.",
        )
    issue = db.get(Issue, issue_id)
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    changes: dict[str, str] = {}

    if payload.priority and payload.priority != issue.priority:
        override_reason = (payload.priority_override_reason or payload.notes).strip()
        if not override_reason:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A reason is required when overriding issue priority.",
            )
        changes["priority"] = f"{issue.priority} -> {payload.priority} (reason: {override_reason})"
        issue.priority = payload.priority
        issue.priority_override_reason = override_reason

    if payload.duplicate_of_issue_id:
        target = db.get(Issue, payload.duplicate_of_issue_id)
        if not target or target.id == issue.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid duplicate target issue.")
        issue.duplicate_of_issue_id = target.id
        issue.status = "duplicate"
        target.support_count += 1
        changes["duplicate_of"] = target.reference_code

    if payload.department_id:
        dept = db.get(Department, payload.department_id)
        if not dept:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")
        issue.department_id = dept.id
        if not payload.status and issue.status in ("reported", "triaged"):
            issue.status = "assigned"

        existing_assignment = db.scalar(
            select(IssueAssignment).where(
                IssueAssignment.issue_id == issue.id,
                IssueAssignment.department_id == dept.id,
            )
        )
        if not existing_assignment:
            db.add(
                IssueAssignment(
                    issue_id=issue.id,
                    department_id=dept.id,
                    assigned_by_persona_id=actor.id if actor else None,
                    status="assigned",
                    notes=payload.notes.strip(),
                )
            )
        elif payload.notes:
            existing_assignment.notes = payload.notes.strip()

        changes["department"] = dept.name
        _create_notification(
            db,
            recipient_role="department_head",
            title=f"Issue Assigned: {issue.reference_code}",
            message=f"{issue.title} assigned to {dept.name}.",
            issue_id=issue.id,
        )

    if payload.status and payload.status != issue.status:
        changes["status"] = f"{issue.status} -> {payload.status}"
        issue.status = payload.status

    summary = (
        f"Operator updated {issue.reference_code}: {', '.join(f'{k}={v}' for k, v in changes.items())}"
        if changes
        else f"Operator reviewed {issue.reference_code}"
    )
    if payload.notes:
        summary = f"{summary} | Note: {payload.notes.strip()}"

    _log_audit(
        db,
        entity_type="issue",
        entity_id=issue.id,
        action="issue.triaged",
        actor=actor,
        summary=summary[:255],
        details=changes,
    )

    db.commit()
    broadcast_event_sync("issue.updated", {"issue_id": issue.id})
    if payload.department_id:
        broadcast_event_sync("issue.assigned", {"issue_id": issue.id, "department_id": payload.department_id})
        broadcast_event_sync("notification.created", {"role": "department_head"})
    return get_issue_detail(db, issue.id)


def list_assignments(
    db: Session,
    *,
    department_id: str | None = None,
    worker_id: str | None = None,
    status_filter: str | None = None,
) -> list[dict]:
    stmt = (
        select(IssueAssignment)
        .options(
            selectinload(IssueAssignment.issue).selectinload(Issue.category),
            selectinload(IssueAssignment.department),
            selectinload(IssueAssignment.worker),
        )
        .order_by(desc(IssueAssignment.created_at))
    )
    if department_id:
        stmt = stmt.where(IssueAssignment.department_id == department_id)
    if worker_id:
        stmt = stmt.where(IssueAssignment.worker_id == worker_id)
    if status_filter:
        stmt = stmt.where(IssueAssignment.status == status_filter)

    rows = db.scalars(stmt).all()
    return [
        {
            "id": a.id,
            "issue_id": a.issue_id,
            "issue_reference_code": a.issue.reference_code,
            "issue_title": a.issue.title,
            "issue_description": a.issue.description,
            "issue_priority": a.issue.priority,
            "issue_status": a.issue.status,
            "issue_location_label": a.issue.location_label,
            "issue_latitude": a.issue.latitude,
            "issue_longitude": a.issue.longitude,
            "category_name": a.issue.category.name if a.issue.category else "Unknown",
            "department_id": a.department_id,
            "department_name": a.department.name if a.department else None,
            "worker_id": a.worker_id,
            "worker_name": a.worker.name if a.worker else None,
            "status": a.status,
            "notes": a.notes,
            "acknowledged_at": a.acknowledged_at,
            "started_at": a.started_at,
            "completed_at": a.completed_at,
            "created_at": a.created_at,
            "updated_at": a.updated_at,
        }
        for a in rows
    ]


def assign_worker(
    db: Session,
    assignment_id: str,
    payload: DepartmentAssignWorkerRequest,
    actor: DemoPersona | None,
) -> IssueAssignmentOut:
    if not actor or actor.role not in ("department_head", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only a Department Head or Operator may allocate workers.",
        )
    assignment = db.scalar(
        select(IssueAssignment)
        .options(
            selectinload(IssueAssignment.issue),
            selectinload(IssueAssignment.department),
        )
        .where(IssueAssignment.id == assignment_id)
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")

    worker = db.get(StaffProfile, payload.worker_id)
    if not worker or worker.department_id != assignment.department_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Worker does not belong to the assigned department.",
        )

    assignment.worker_id = worker.id
    if payload.notes:
        assignment.notes = payload.notes.strip()

    _log_audit(
        db,
        entity_type="issue",
        entity_id=assignment.issue_id,
        action="assignment.worker_allocated",
        actor=actor,
        summary=f"Allocated {worker.name} to {assignment.issue.reference_code}.",
        details={"worker_id": worker.id, "worker_name": worker.name},
    )
    _create_notification(
        db,
        recipient_role="worker",
        recipient_persona_id=worker.persona_id,
        title=f"New Field Task: {assignment.issue.reference_code}",
        message=f"Assigned to {worker.name}: {assignment.issue.title}",
        issue_id=assignment.issue_id,
    )

    db.commit()
    broadcast_event_sync("issue.assigned", {"issue_id": assignment.issue_id, "worker_id": worker.id})
    broadcast_event_sync("notification.created", {"role": "worker"})
    db.refresh(assignment)
    return IssueAssignmentOut(
        id=assignment.id,
        issue_id=assignment.issue_id,
        department_id=assignment.department_id,
        department_name=assignment.department.name if assignment.department else None,
        worker_id=assignment.worker_id,
        worker_name=worker.name,
        status=assignment.status,
        notes=assignment.notes,
        acknowledged_at=assignment.acknowledged_at,
        started_at=assignment.started_at,
        completed_at=assignment.completed_at,
        created_at=assignment.created_at,
        updated_at=assignment.updated_at,
    )


def update_worker_progress(
    db: Session,
    assignment_id: str,
    payload: WorkerProgressRequest,
    actor: DemoPersona | None,
) -> IssueAssignmentOut:
    if not actor or actor.role not in ("worker", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only an assigned Field Worker or Operator may update task progress.",
        )
    assignment = db.scalar(
        select(IssueAssignment)
        .options(
            selectinload(IssueAssignment.issue),
            selectinload(IssueAssignment.department),
            selectinload(IssueAssignment.worker),
        )
        .where(IssueAssignment.id == assignment_id)
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if actor.role == "worker":
        if not assignment.worker_id or (
            assignment.worker
            and assignment.worker.persona_id is not None
            and assignment.worker.persona_id != actor.id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Field Workers may only update their own assigned tasks.",
            )

    now = utc_now()
    assignment.status = payload.status
    if payload.notes:
        assignment.notes = payload.notes.strip()

    if payload.status == "acknowledged":
        assignment.acknowledged_at = assignment.acknowledged_at or now
        assignment.issue.status = "acknowledged"
    elif payload.status == "in_progress":
        assignment.acknowledged_at = assignment.acknowledged_at or now
        assignment.started_at = assignment.started_at or now
        assignment.issue.status = "in_progress"
    elif payload.status == "completed":
        assignment.acknowledged_at = assignment.acknowledged_at or now
        assignment.started_at = assignment.started_at or now
        assignment.completed_at = now
        assignment.issue.status = "resolved"

    if payload.evidence:
        file_url = _save_evidence_file(assignment.issue_id, payload.evidence)
        db.add(
            IssueEvidence(
                issue_id=assignment.issue_id,
                uploaded_by_persona_id=actor.id if actor else None,
                evidence_type="completion_proof",
                file_name=payload.evidence.file_name,
                mime_type=payload.evidence.mime_type,
                file_url=file_url,
                caption=payload.evidence.caption or "Field completion evidence",
            )
        )

    _log_audit(
        db,
        entity_type="issue",
        entity_id=assignment.issue_id,
        action=f"assignment.{payload.status}",
        actor=actor,
        summary=f"Field worker updated {assignment.issue.reference_code} to {payload.status}.",
        details={"notes": payload.notes},
    )
    _create_notification(
        db,
        recipient_role="operator",
        title=f"Task {payload.status.replace('_', ' ').title()}: {assignment.issue.reference_code}",
        message=f"{assignment.issue.title} is now {payload.status.replace('_', ' ')}.",
        issue_id=assignment.issue_id,
    )
    if assignment.issue.created_by_persona_id:
        _create_notification(
            db,
            recipient_role="citizen",
            recipient_persona_id=assignment.issue.created_by_persona_id,
            title=f"Update on {assignment.issue.reference_code}",
            message=f"Your reported issue '{assignment.issue.title}' is now {assignment.issue.status.replace('_', ' ')}.",
            issue_id=assignment.issue_id,
        )

    db.commit()
    broadcast_event_sync("assignment.progress_updated", {"assignment_id": assignment.id, "status": payload.status})
    broadcast_event_sync("issue.updated", {"issue_id": assignment.issue_id})
    broadcast_event_sync("notification.created", {"role": "operator"})
    db.refresh(assignment)
    return IssueAssignmentOut(
        id=assignment.id,
        issue_id=assignment.issue_id,
        department_id=assignment.department_id,
        department_name=assignment.department.name if assignment.department else None,
        worker_id=assignment.worker_id,
        worker_name=assignment.worker.name if assignment.worker else None,
        status=assignment.status,
        notes=assignment.notes,
        acknowledged_at=assignment.acknowledged_at,
        started_at=assignment.started_at,
        completed_at=assignment.completed_at,
        created_at=assignment.created_at,
        updated_at=assignment.updated_at,
    )


def add_issue_support(db: Session, issue_id: str, actor: DemoPersona | None) -> IssueDetailOut:
    if not actor:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Active demo persona required.")
    issue = db.get(Issue, issue_id)
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    if issue.status == "duplicate" and issue.duplicate_of_issue_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Support must be recorded on the canonical issue rather than a duplicate.",
        )

    existing = db.scalar(
        select(IssueSupport).where(
            IssueSupport.issue_id == issue.id,
            IssueSupport.persona_id == actor.id,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already supported this issue.",
        )

    db.add(IssueSupport(issue_id=issue.id, persona_id=actor.id))
    db.flush()
    support_rows = db.scalars(select(IssueSupport.id).where(IssueSupport.issue_id == issue.id)).all()
    issue.support_count = max(1, len(support_rows))
    _log_audit(
        db,
        entity_type="issue",
        entity_id=issue.id,
        action="issue.supported",
        actor=actor,
        summary=f"Community support added to {issue.reference_code} (total supports: {len(support_rows)}).",
    )
    db.commit()
    broadcast_event_sync("issue.updated", {"issue_id": issue.id})
    return get_issue_detail(db, issue.id, active_persona_id=actor.id)


def remove_issue_support(db: Session, issue_id: str, actor: DemoPersona | None) -> IssueDetailOut:
    if not actor:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Active demo persona required.")
    issue = db.get(Issue, issue_id)
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")

    existing = db.scalar(
        select(IssueSupport).where(
            IssueSupport.issue_id == issue.id,
            IssueSupport.persona_id == actor.id,
        )
    )
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active support found for this persona on this issue.",
        )

    db.delete(existing)
    db.flush()
    support_rows = db.scalars(select(IssueSupport.id).where(IssueSupport.issue_id == issue.id)).all()
    issue.support_count = max(1, len(support_rows))
    _log_audit(
        db,
        entity_type="issue",
        entity_id=issue.id,
        action="issue.support_withdrawn",
        actor=actor,
        summary=f"Community support withdrawn from {issue.reference_code} (total supports: {len(support_rows)}).",
    )
    db.commit()
    broadcast_event_sync("issue.updated", {"issue_id": issue.id})
    return get_issue_detail(db, issue.id, active_persona_id=actor.id)
