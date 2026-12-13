"""Sprint 4 community issue_supports table

Revision ID: 0003_sprint4_support
Revises: 0002_sprint2
Create Date: 2026-12-13 12:30:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_sprint4_support"
down_revision: Union[str, None] = "0002_sprint2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "issue_supports",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("issue_id", sa.String(36), sa.ForeignKey("issues.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("persona_id", sa.String(36), sa.ForeignKey("demo_personas.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("issue_id", "persona_id", name="uq_issue_support_persona"),
    )


def downgrade() -> None:
    op.drop_table("issue_supports")
