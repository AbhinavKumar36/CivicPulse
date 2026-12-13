"""Sprint 2 intelligence fields and emergency SOS tables

Revision ID: 0002_sprint2
Revises: 0001_sprint1
Create Date: 2026-12-13 12:18:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_sprint2"
down_revision: Union[str, None] = "0001_sprint1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("staff_profiles") as batch_op:
        batch_op.add_column(sa.Column("skills_csv", sa.String(255), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("base_latitude", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("base_longitude", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("base_location_label", sa.String(120), nullable=False, server_default=""))

    with op.batch_alter_table("issues") as batch_op:
        batch_op.add_column(sa.Column("priority_score", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("priority_explanation", sa.Text(), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("priority_factors_json", sa.Text(), nullable=False, server_default="{}"))
        batch_op.add_column(sa.Column("priority_override_reason", sa.Text(), nullable=False, server_default=""))

    op.create_table(
        "emergency_categories",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("code", sa.String(50), nullable=False, unique=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("default_severity", sa.String(20), nullable=False, server_default="high"),
        sa.Column("required_skills_csv", sa.String(255), nullable=False, server_default=""),
        sa.Column("is_demo_seed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "emergency_incidents",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("reference_code", sa.String(30), nullable=False, unique=True),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category_id", sa.String(36), sa.ForeignKey("emergency_categories.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("severity", sa.String(20), nullable=False, server_default="high"),
        sa.Column("status", sa.String(30), nullable=False, server_default="open"),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("location_label", sa.String(200), nullable=False, server_default=""),
        sa.Column("ward_name", sa.String(80), nullable=False, server_default=""),
        sa.Column("created_by_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "emergency_reports",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("reference_code", sa.String(30), nullable=False, unique=True),
        sa.Column("category_id", sa.String(36), sa.ForeignKey("emergency_categories.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("reporter_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_anonymous", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("location_label", sa.String(200), nullable=False, server_default=""),
        sa.Column("ward_name", sa.String(80), nullable=False, server_default=""),
        sa.Column("evidence_url", sa.String(500), nullable=False, server_default=""),
        sa.Column("status", sa.String(30), nullable=False, server_default="submitted"),
        sa.Column("incident_id", sa.String(36), sa.ForeignKey("emergency_incidents.id", ondelete="SET NULL"), nullable=True),
        sa.Column("operator_notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "sos_activations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("incident_id", sa.String(36), sa.ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("activated_by_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("ended_by_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("activation_reason", sa.Text(), nullable=False, server_default=""),
        sa.Column("end_reason", sa.Text(), nullable=False, server_default=""),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "department_acknowledgements",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("incident_id", sa.String(36), sa.ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("department_id", sa.String(36), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("acknowledged_by_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="pending"),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "responder_dispatches",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("incident_id", sa.String(36), sa.ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("department_id", sa.String(36), sa.ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("worker_id", sa.String(36), sa.ForeignKey("staff_profiles.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("assigned_by_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="dispatched"),
        sa.Column("match_score", sa.Float(), nullable=False, server_default="0"),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("arrived_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "emergency_event_history",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("incident_id", sa.String(36), sa.ForeignKey("emergency_incidents.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("report_id", sa.String(36), sa.ForeignKey("emergency_reports.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("action", sa.String(60), nullable=False),
        sa.Column("actor_persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="SET NULL"), nullable=True),
        sa.Column("actor_role", sa.String(30), nullable=False, server_default="system"),
        sa.Column("summary", sa.String(255), nullable=False),
        sa.Column("details_json", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    for tbl in [
        "emergency_event_history",
        "responder_dispatches",
        "department_acknowledgements",
        "sos_activations",
        "emergency_reports",
        "emergency_incidents",
        "emergency_categories",
    ]:
        op.drop_table(tbl)

    with op.batch_alter_table("issues") as batch_op:
        batch_op.drop_column("priority_override_reason")
        batch_op.drop_column("priority_factors_json")
        batch_op.drop_column("priority_explanation")
        batch_op.drop_column("priority_score")

    with op.batch_alter_table("staff_profiles") as batch_op:
        batch_op.drop_column("base_location_label")
        batch_op.drop_column("base_longitude")
        batch_op.drop_column("base_latitude")
        batch_op.drop_column("skills_csv")
