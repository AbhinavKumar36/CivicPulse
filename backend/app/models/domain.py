from datetime import datetime, timezone
import uuid

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    staff_members: Mapped[list["StaffProfile"]] = relationship(back_populates="department")
    categories: Mapped[list["IssueCategory"]] = relationship(back_populates="default_department")


class IssueCategory(Base):
    __tablename__ = "issue_categories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    default_department_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True
    )
    default_priority: Mapped[str] = mapped_column(String(20), default="medium", nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    default_department: Mapped[Department | None] = relationship(back_populates="categories")


class DemoPersona(Base):
    __tablename__ = "demo_personas"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    role: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    handle: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    department_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True
    )
    ward_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    department: Mapped[Department | None] = relationship()


class DemoSession(Base):
    __tablename__ = "demo_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    session_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, default="default")
    active_persona_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="RESTRICT"), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    active_persona: Mapped[DemoPersona] = relationship()


class StaffProfile(Base):
    __tablename__ = "staff_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    department_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    staff_role: Mapped[str] = mapped_column(String(30), nullable=False, index=True)  # head | worker
    designation: Mapped[str] = mapped_column(String(100), default="", nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    skills_csv: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    base_latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    base_longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    base_location_label: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    department: Mapped[Department] = relationship(back_populates="staff_members")
    persona: Mapped[DemoPersona | None] = relationship()


class Issue(Base):
    __tablename__ = "issues"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    reference_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("issue_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(30), default="reported", nullable=False, index=True)
    priority: Mapped[str] = mapped_column(String(20), default="medium", nullable=False, index=True)
    priority_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    priority_explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    priority_factors_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    priority_override_reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    ward_name: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    department_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    duplicate_of_issue_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="SET NULL"), nullable=True
    )
    created_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    support_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    category: Mapped[IssueCategory] = relationship()
    department: Mapped[Department | None] = relationship()
    created_by_persona: Mapped[DemoPersona | None] = relationship()
    reports: Mapped[list["IssueReport"]] = relationship(back_populates="issue")
    supports: Mapped[list["IssueSupport"]] = relationship(back_populates="issue")
    evidence_items: Mapped[list["IssueEvidence"]] = relationship(back_populates="issue")
    assignments: Mapped[list["IssueAssignment"]] = relationship(back_populates="issue")

    __table_args__ = (
        Index("ix_issues_lat_lng", "latitude", "longitude"),
    )


class IssueReport(Base):
    __tablename__ = "issue_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    issue_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    reporter_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    issue: Mapped[Issue] = relationship(back_populates="reports")
    reporter_persona: Mapped[DemoPersona | None] = relationship()


class IssueSupport(Base):
    __tablename__ = "issue_supports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    issue_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    persona_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    issue: Mapped[Issue] = relationship(back_populates="supports")

    __table_args__ = (
        UniqueConstraint("issue_id", "persona_id", name="uq_issue_support_persona"),
    )


class IssueEvidence(Base):
    __tablename__ = "issue_evidence"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    issue_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    uploaded_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    evidence_type: Mapped[str] = mapped_column(String(30), default="citizen_report", nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_url: Mapped[str] = mapped_column(String(500), nullable=False)
    caption: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    issue: Mapped[Issue] = relationship(back_populates="evidence_items")


class IssueAssignment(Base):
    __tablename__ = "issue_assignments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    issue_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    department_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    assigned_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    worker_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("staff_profiles.id", ondelete="SET NULL"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(30), default="assigned", nullable=False, index=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    issue: Mapped[Issue] = relationship(back_populates="assignments")
    department: Mapped[Department] = relationship()
    worker: Mapped[StaffProfile | None] = relationship()


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    recipient_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    recipient_role: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    issue_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("issues.id", ondelete="SET NULL"), nullable=True
    )
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    actor_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(30), default="system", nullable=False)
    summary: Mapped[str] = mapped_column(String(255), nullable=False)
    details_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)


# --- Sprint 2: Emergency & SOS Coordination Models ---


class EmergencyCategory(Base):
    __tablename__ = "emergency_categories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    default_severity: Mapped[str] = mapped_column(String(20), default="high", nullable=False)
    required_skills_csv: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    is_demo_seed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class EmergencyIncident(Base):
    __tablename__ = "emergency_incidents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    reference_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("emergency_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    severity: Mapped[str] = mapped_column(String(20), default="high", nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(30), default="open", nullable=False, index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    ward_name: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    created_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    category: Mapped[EmergencyCategory] = relationship()
    reports: Mapped[list["EmergencyReport"]] = relationship(back_populates="incident")
    sos_activations: Mapped[list["SosActivation"]] = relationship(back_populates="incident")
    acknowledgements: Mapped[list["DepartmentAcknowledgement"]] = relationship(back_populates="incident")
    dispatches: Mapped[list["ResponderDispatch"]] = relationship(back_populates="incident")


class EmergencyReport(Base):
    __tablename__ = "emergency_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    reference_code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)
    category_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("emergency_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    reporter_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True, index=True
    )
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_label: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    ward_name: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    evidence_url: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="submitted", nullable=False, index=True)
    incident_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("emergency_incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    operator_notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    category: Mapped[EmergencyCategory] = relationship()
    incident: Mapped[EmergencyIncident | None] = relationship(back_populates="reports")


class SosActivation(Base):
    __tablename__ = "sos_activations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    activated_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    ended_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    activation_reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    end_reason: Mapped[str] = mapped_column(Text, default="", nullable=False)
    activated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[EmergencyIncident] = relationship(back_populates="sos_activations")


class DepartmentAcknowledgement(Base):
    __tablename__ = "department_acknowledgements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    department_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    acknowledged_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False, index=True)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    incident: Mapped[EmergencyIncident] = relationship(back_populates="acknowledgements")
    department: Mapped[Department] = relationship()


class ResponderDispatch(Base):
    __tablename__ = "responder_dispatches"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    department_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    worker_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("staff_profiles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    assigned_by_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(30), default="dispatched", nullable=False, index=True)
    match_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    arrived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    incident: Mapped[EmergencyIncident] = relationship(back_populates="dispatches")
    department: Mapped[Department] = relationship()
    worker: Mapped[StaffProfile] = relationship()


class EmergencyEventHistory(Base):
    __tablename__ = "emergency_event_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    incident_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    report_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("emergency_reports.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    actor_persona_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True
    )
    actor_role: Mapped[str] = mapped_column(String(30), default="system", nullable=False)
    summary: Mapped[str] = mapped_column(String(255), nullable=False)
    details_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
