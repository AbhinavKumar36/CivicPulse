from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


IssueStatus = Literal[
    "reported",
    "triaged",
    "assigned",
    "acknowledged",
    "in_progress",
    "resolved",
    "closed",
    "duplicate",
]

IssuePriority = Literal["low", "medium", "high", "critical"]
DemoRole = Literal["citizen", "operator", "department_head", "worker"]
AssignmentStatus = Literal["assigned", "acknowledged", "in_progress", "completed"]


class HealthResponse(BaseModel):
    status: str
    database: str
    environment: str
    demo_mode: bool = True


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    description: str
    is_demo_seed: bool


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    description: str
    default_department_id: str | None
    default_priority: str
    is_demo_seed: bool


class StaffProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    persona_id: str | None
    department_id: str
    name: str
    staff_role: str
    designation: str
    is_available: bool
    is_demo_seed: bool


class DemoPersonaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    display_name: str
    handle: str
    department_id: str | None
    ward_name: str | None
    is_demo_seed: bool


class DemoSelectRoleRequest(BaseModel):
    persona_id: str | None = None
    role: DemoRole | None = None


class DemoContextOut(BaseModel):
    demo_mode: bool = True
    kyc_adapter: str = "mock-digilocker-dev-only"
    active_persona: DemoPersonaOut | None


class EvidenceCreateInput(BaseModel):
    file_name: str = Field(..., min_length=1, max_length=255)
    mime_type: str = Field(default="image/png", max_length=100)
    content_base64: str = Field(..., min_length=1)
    caption: str = Field(default="", max_length=255)
    evidence_type: Literal["citizen_report", "completion_proof", "operator_note"] = "citizen_report"


class IssueEvidenceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    issue_id: str
    evidence_type: str
    file_name: str
    mime_type: str
    file_url: str
    caption: str
    created_at: datetime


class IssueReportCreate(BaseModel):
    title: str = Field(..., min_length=4, max_length=160)
    description: str = Field(..., min_length=8, max_length=2000)
    category_id: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    location_label: str = Field(default="", max_length=200)
    ward_name: str = Field(default="", max_length=80)
    is_anonymous: bool = False
    evidence: EvidenceCreateInput | None = None


class IssueReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    issue_id: str
    is_anonymous: bool
    description: str
    latitude: float
    longitude: float
    location_label: str
    created_at: datetime


class IssueAssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    issue_id: str
    department_id: str
    department_name: str | None = None
    worker_id: str | None
    worker_name: str | None = None
    status: str
    notes: str
    acknowledged_at: datetime | None
    started_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class AuditEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    entity_type: str
    entity_id: str
    action: str
    actor_role: str
    summary: str
    created_at: datetime


class IssueSummaryOut(BaseModel):
    id: str
    reference_code: str
    title: str
    description: str
    category_id: str
    category_name: str
    status: str
    priority: str
    priority_score: float | None = None
    priority_explanation: str = ""
    priority_override_reason: str = ""
    latitude: float
    longitude: float
    location_label: str
    ward_name: str
    department_id: str | None
    department_name: str | None
    duplicate_of_issue_id: str | None
    is_anonymous: bool
    support_count: int
    community_support_count: int = 0
    independent_report_count: int = 1
    supported_by_me: bool = False
    evidence_count: int
    created_at: datetime
    updated_at: datetime


class IssueDetailOut(IssueSummaryOut):
    reports: list[IssueReportOut]
    evidence_items: list[IssueEvidenceOut]
    assignments: list[IssueAssignmentOut]
    duplicate_candidates: list[IssueSummaryOut]
    audit_events: list[AuditEventOut]


class OperatorTriageUpdate(BaseModel):
    priority: IssuePriority | None = None
    priority_override_reason: str = Field(default="", max_length=500)
    status: IssueStatus | None = None
    department_id: str | None = None
    duplicate_of_issue_id: str | None = None
    notes: str = Field(default="", max_length=500)


class DepartmentAssignWorkerRequest(BaseModel):
    worker_id: str
    notes: str = Field(default="", max_length=500)


class WorkerProgressRequest(BaseModel):
    status: Literal["acknowledged", "in_progress", "completed"]
    notes: str = Field(default="", max_length=500)
    evidence: EvidenceCreateInput | None = None


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    recipient_persona_id: str | None
    recipient_role: str | None
    title: str
    message: str
    issue_id: str | None
    is_read: bool
    created_at: datetime
