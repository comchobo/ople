"""Add optional worksheet reflection without rewriting existing sheets or ink."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0006"
down_revision = "0005"


def upgrade():
    op.add_column("planner", sa.Column("reflection", JSONB, nullable=False, server_default="{}"))


def downgrade():
    op.drop_column("planner", "reflection")
