from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.civic import EvidenceCreateInput

EmergencySeverity = Literal["high", "critical", "catastrophic"]
EmergencyReportStatus = Literal["submitted", "verified", "rejected", "linked_to_incident"]
IncidentStatus = Literal["open", "sos_active", "broadcast_ended", "resolved", "closed"]
ResponderStatus = Literal["dispatched", "acknowledged", "en_route", "on_scene", "completed"]


class EmergencyCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    description: str
    default_severity: str
    required_skills_csv: str
    is_demo_seed: bool


class EmergencyReportCreate(BaseModel):
    title: str = Field(..., min_length=4, max_length=160)
    description: str = Field(..., min_length=8, max_length=2000)
    category_id: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    location_label: str = Field(default="", max_length=200)
    ward_name: str = Field(default="", max_length=80)
    is_anonymous: bool = False
    evidence: EvidenceCreateInput | None = None


class EmergencyReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    reference_code: str
    category_id: str
    category_name: str = ""
    is_anonymous: bool
    title: str
    description: str
    latitude: float
    longitude: float
    location_label: str
    ward_name: str
    evidence_url: str
    status: str
    incident_id: str | None
    operator_notes: str
    created_at: datetime
    updated_at: datetime


class EmergencyReportReviewRequest(BaseModel):
    decision: Literal["verify", "reject"]
    severity: EmergencySeverity = "critical"
    notes: str = Field(default="", max_length=500)


class SosActivationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    is_active: bool
    activation_reason: str
    end_reason: str
    activated_at: datetime
    ended_at: datetime | None


class DepartmentAckOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    department_id: str
    department_name: str = ""
    status: str
    notes: str
    acknowledged_at: datetime | None
    created_at: datetime


class ResponderDispatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    department_id: str
    department_name: str = ""
    worker_id: str
    worker_name: str = ""
    status: str
    match_score: float
    notes: str
    acknowledged_at: datetime | None
    arrived_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class EmergencyEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str | None
    report_id: str | None
    action: str
    actor_role: str
    summary: str
    created_at: datetime


class EmergencyIncidentOut(BaseModel):
    id: str
    reference_code: str
    title: str
    description: str
    category_id: str
    category_name: str
    severity: str
    status: str
    latitude: float
    longitude: float
    location_label: str
    ward_name: str
    closed_at: datetime | None
    created_at: datetime
    updated_at: datetime
    active_sos: SosActivationOut | None = None
    acknowledgements: list[DepartmentAckOut] = []
    dispatches: list[ResponderDispatchOut] = []
    event_history: list[EmergencyEventOut] = []


class SosActionRequest(BaseModel):
    reason: str = Field(..., min_length=4, max_length=500)


class DepartmentAckRequest(BaseModel):
    department_id: str
    notes: str = Field(default="", max_length=500)


class DispatchResponderRequest(BaseModel):
    department_id: str
    worker_id: str
    notes: str = Field(default="", max_length=500)


class ResponderProgressRequest(BaseModel):
    status: Literal["acknowledged", "en_route", "on_scene", "completed"]
    notes: str = Field(default="", max_length=500)


class RankedResponderOut(BaseModel):
    worker_id: str
    worker_name: str
    department_id: str
    department_name: str
    designation: str
    is_available: bool
    skills: list[str]
    matched_skills: list[str]
    distance_km: float
    active_workload: int
    match_score: float
    base_location_label: str
    location_is_simulated: bool


class HotspotOut(BaseModel):
    hotspot_id: str
    center_latitude: float
    center_longitude: float
    distinct_issues: int
    independent_reports: int
    categories: list[str]
    average_priority: str
    average_priority_score: float
    recurrence_level: str
    issue_ids: list[str]
    location_sample: str


class PriorityAnalysisOut(BaseModel):
    priority: str
    score: float
    factors: dict[str, Any]
    explanation: str
