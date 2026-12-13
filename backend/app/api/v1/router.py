from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import check_db_health, get_db
from app.models.domain import (
    DemoPersona,
    Department,
    EmergencyCategory,
    Issue,
    IssueCategory,
    Notification,
    StaffProfile,
)
from app.schemas.civic import (
    CategoryOut,
    DemoContextOut,
    DemoPersonaOut,
    DemoSelectRoleRequest,
    DepartmentAssignWorkerRequest,
    DepartmentOut,
    HealthResponse,
    IssueAssignmentOut,
    IssueDetailOut,
    IssueReportCreate,
    IssueSummaryOut,
    NotificationOut,
    OperatorTriageUpdate,
    StaffProfileOut,
    WorkerProgressRequest,
)
from app.schemas.emergency import (
    DepartmentAckRequest,
    DispatchResponderRequest,
    EmergencyCategoryOut,
    EmergencyIncidentOut,
    EmergencyReportCreate,
    EmergencyReportOut,
    EmergencyReportReviewRequest,
    HotspotOut,
    PriorityAnalysisOut,
    RankedResponderOut,
    ResponderProgressRequest,
    SosActionRequest,
)
from app.services import civic_service, emergency_service, intelligence_service, ward_service

router = APIRouter(prefix="/api/v1", tags=["v1"])


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    settings = get_settings()
    db_ok = check_db_health(db)
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        database="connected" if db_ok else "error",
        environment=settings.environment,
        demo_mode=True,
    )


@router.get("/demo/roles", response_model=list[DemoPersonaOut])
def list_demo_roles(db: Session = Depends(get_db)) -> list[DemoPersonaOut]:
    personas = db.scalars(select(DemoPersona).order_by(DemoPersona.created_at.asc())).all()
    return [DemoPersonaOut.model_validate(p) for p in personas]


@router.get("/demo/current-context", response_model=DemoContextOut)
def get_demo_context(db: Session = Depends(get_db)) -> DemoContextOut:
    return civic_service.get_current_context(db)


@router.post("/demo/select-role", response_model=DemoContextOut)
def select_demo_role(
    payload: DemoSelectRoleRequest, db: Session = Depends(get_db)
) -> DemoContextOut:
    return civic_service.select_demo_persona(db, persona_id=payload.persona_id, role=payload.role)


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(db: Session = Depends(get_db)) -> list[DepartmentOut]:
    rows = db.scalars(select(Department).order_by(Department.name.asc())).all()
    return [DepartmentOut.model_validate(d) for d in rows]


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)) -> list[CategoryOut]:
    rows = db.scalars(select(IssueCategory).order_by(IssueCategory.name.asc())).all()
    return [CategoryOut.model_validate(c) for c in rows]


@router.get("/staff", response_model=list[StaffProfileOut])
def list_staff(
    department_id: str | None = Query(default=None),
    staff_role: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[StaffProfileOut]:
    stmt = select(StaffProfile).order_by(StaffProfile.name.asc())
    if department_id:
        stmt = stmt.where(StaffProfile.department_id == department_id)
    if staff_role:
        stmt = stmt.where(StaffProfile.staff_role == staff_role)
    rows = db.scalars(stmt).all()
    return [StaffProfileOut.model_validate(s) for s in rows]


@router.get("/issues", response_model=list[IssueSummaryOut])
def list_issues(
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    department_id: str | None = Query(default=None),
    ward_name: str | None = Query(default=None),
    mine: bool = Query(default=False),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[IssueSummaryOut]:
    ctx = civic_service.get_current_context(db)
    active_persona_id = ctx.active_persona.id if ctx.active_persona else None
    mine_persona_id = active_persona_id if mine else None
    return civic_service.list_issues(
        db,
        status_filter=status,
        priority_filter=priority,
        department_id=department_id,
        ward_name=ward_name,
        mine_persona_id=mine_persona_id,
        search=search,
        active_persona_id=active_persona_id,
    )


@router.post("/issues", response_model=IssueDetailOut, status_code=status.HTTP_201_CREATED)
def submit_issue(
    payload: IssueReportCreate, db: Session = Depends(get_db)
) -> IssueDetailOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.create_citizen_issue(db, payload, actor)


@router.get("/issues/{issue_id}", response_model=IssueDetailOut)
def get_issue(issue_id: str, db: Session = Depends(get_db)) -> IssueDetailOut:
    ctx = civic_service.get_current_context(db)
    active_persona_id = ctx.active_persona.id if ctx.active_persona else None
    return civic_service.get_issue_detail(db, issue_id, active_persona_id=active_persona_id)


@router.post("/issues/{issue_id}/support", response_model=IssueDetailOut)
def support_issue(issue_id: str, db: Session = Depends(get_db)) -> IssueDetailOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.add_issue_support(db, issue_id, actor)


@router.delete("/issues/{issue_id}/support", response_model=IssueDetailOut)
def withdraw_issue_support(issue_id: str, db: Session = Depends(get_db)) -> IssueDetailOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.remove_issue_support(db, issue_id, actor)


@router.get("/wards")
def list_wards() -> list[dict]:
    return ward_service.list_wards()


@router.get("/wards/geojson")
def get_wards_geojson() -> dict:
    return ward_service.get_sanitized_geojson()


@router.patch("/issues/{issue_id}/triage", response_model=IssueDetailOut)
def triage_issue(
    issue_id: str, payload: OperatorTriageUpdate, db: Session = Depends(get_db)
) -> IssueDetailOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.triage_issue(db, issue_id, payload, actor)


@router.get("/assignments")
def list_assignments(
    department_id: str | None = Query(default=None),
    worker_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict]:
    return civic_service.list_assignments(
        db,
        department_id=department_id,
        worker_id=worker_id,
        status_filter=status,
    )


@router.post("/assignments/{assignment_id}/assign-worker", response_model=IssueAssignmentOut)
def assign_worker(
    assignment_id: str,
    payload: DepartmentAssignWorkerRequest,
    db: Session = Depends(get_db),
) -> IssueAssignmentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.assign_worker(db, assignment_id, payload, actor)


@router.post("/assignments/{assignment_id}/progress", response_model=IssueAssignmentOut)
def update_assignment_progress(
    assignment_id: str,
    payload: WorkerProgressRequest,
    db: Session = Depends(get_db),
) -> IssueAssignmentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return civic_service.update_worker_progress(db, assignment_id, payload, actor)


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    role: str | None = Query(default=None),
    unread_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    stmt = select(Notification).order_by(desc(Notification.created_at)).limit(50)
    if role:
        stmt = stmt.where(Notification.recipient_role == role)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    rows = db.scalars(stmt).all()
    return [NotificationOut.model_validate(n) for n in rows]


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: str, db: Session = Depends(get_db)
) -> NotificationOut:
    notif = db.get(Notification, notification_id)
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


# --- Sprint 2: Civic Intelligence Endpoints ---


@router.get("/intelligence/hotspots", response_model=list[HotspotOut])
def get_civic_hotspots(
    radius_km: float = Query(default=1.2, ge=0.1, le=20.0),
    db: Session = Depends(get_db),
) -> list[HotspotOut]:
    return [HotspotOut(**h) for h in intelligence_service.detect_civic_hotspots(db, radius_km=radius_km)]


@router.get("/issues/{issue_id}/priority-analysis", response_model=PriorityAnalysisOut)
def get_issue_priority_analysis(
    issue_id: str, db: Session = Depends(get_db)
) -> PriorityAnalysisOut:
    issue = db.get(Issue, issue_id)
    if not issue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found.")
    cat = db.get(IssueCategory, issue.category_id)
    if not cat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    result = intelligence_service.compute_issue_priority(
        db,
        category=cat,
        title=issue.title,
        description=issue.description,
        latitude=issue.latitude,
        longitude=issue.longitude,
        support_count=issue.support_count,
        evidence_count=len(issue.evidence_items),
        exclude_issue_id=issue.id,
    )
    return PriorityAnalysisOut(**result)


# --- Sprint 2: Emergency & SOS Coordination Endpoints ---


@router.get("/emergency-categories", response_model=list[EmergencyCategoryOut])
def list_emergency_categories(db: Session = Depends(get_db)) -> list[EmergencyCategoryOut]:
    rows = db.scalars(select(EmergencyCategory).order_by(EmergencyCategory.name.asc())).all()
    return [EmergencyCategoryOut.model_validate(c) for c in rows]


@router.get("/emergencies/reports", response_model=list[EmergencyReportOut])
def list_emergency_reports(db: Session = Depends(get_db)) -> list[EmergencyReportOut]:
    return emergency_service.list_emergency_reports(db)


@router.post("/emergencies/reports", response_model=EmergencyReportOut, status_code=status.HTTP_201_CREATED)
def submit_emergency_report(
    payload: EmergencyReportCreate, db: Session = Depends(get_db)
) -> EmergencyReportOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.create_emergency_report(db, payload, actor)


@router.post("/emergencies/reports/{report_id}/review")
def review_emergency_report(
    report_id: str,
    payload: EmergencyReportReviewRequest,
    db: Session = Depends(get_db),
) -> dict:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.review_emergency_report(db, report_id, payload, actor)


@router.get("/emergencies/incidents", response_model=list[EmergencyIncidentOut])
def list_emergency_incidents(db: Session = Depends(get_db)) -> list[EmergencyIncidentOut]:
    return emergency_service.list_incidents(db)


@router.get("/emergencies/incidents/{incident_id}", response_model=EmergencyIncidentOut)
def get_emergency_incident(incident_id: str, db: Session = Depends(get_db)) -> EmergencyIncidentOut:
    return emergency_service.get_incident_detail(db, incident_id)


@router.post("/emergencies/incidents/{incident_id}/activate-sos", response_model=EmergencyIncidentOut)
def activate_sos(
    incident_id: str, payload: SosActionRequest, db: Session = Depends(get_db)
) -> EmergencyIncidentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.activate_sos(db, incident_id, payload, actor)


@router.post("/emergencies/incidents/{incident_id}/end-sos", response_model=EmergencyIncidentOut)
def end_sos(
    incident_id: str, payload: SosActionRequest, db: Session = Depends(get_db)
) -> EmergencyIncidentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.end_sos_broadcast(db, incident_id, payload, actor)


@router.post("/emergencies/incidents/{incident_id}/close", response_model=EmergencyIncidentOut)
def close_emergency_incident(
    incident_id: str, payload: SosActionRequest, db: Session = Depends(get_db)
) -> EmergencyIncidentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.close_incident(db, incident_id, payload, actor)


@router.post("/emergencies/incidents/{incident_id}/acknowledge", response_model=EmergencyIncidentOut)
def acknowledge_department_incident(
    incident_id: str, payload: DepartmentAckRequest, db: Session = Depends(get_db)
) -> EmergencyIncidentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.acknowledge_department_incident(db, incident_id, payload, actor)


@router.get("/emergencies/incidents/{incident_id}/ranked-responders", response_model=list[RankedResponderOut])
def get_ranked_responders(
    incident_id: str,
    department_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[RankedResponderOut]:
    from app.models.domain import EmergencyIncident

    inc = db.get(EmergencyIncident, incident_id)
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency incident not found.")
    return [
        RankedResponderOut(**r)
        for r in intelligence_service.rank_responders_for_incident(db, inc, department_id=department_id)
    ]


@router.post("/emergencies/incidents/{incident_id}/dispatch", response_model=EmergencyIncidentOut)
def dispatch_responder(
    incident_id: str, payload: DispatchResponderRequest, db: Session = Depends(get_db)
) -> EmergencyIncidentOut:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.dispatch_responder(db, incident_id, payload, actor)


@router.get("/emergencies/dispatches")
def list_responder_dispatches(
    worker_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict]:
    return emergency_service.list_responder_dispatches(db, worker_id=worker_id)


@router.post("/emergencies/dispatches/{dispatch_id}/progress")
def update_responder_progress(
    dispatch_id: str, payload: ResponderProgressRequest, db: Session = Depends(get_db)
) -> dict:
    ctx = civic_service.get_current_context(db)
    actor = db.get(DemoPersona, ctx.active_persona.id) if ctx.active_persona else None
    return emergency_service.update_responder_progress(db, dispatch_id, payload, actor)
