"""Store submitted questions and transcripts alongside their private recordings."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade():
    op.create_table(
        "interviewquestion",
        sa.Column("user_id", sa.String(), sa.ForeignKey("user.id"), primary_key=True),
        sa.Column("interview_id", sa.String(), primary_key=True),
        sa.Column("question_index", sa.Integer(), primary_key=True),
        sa.Column("text", sa.Text(), nullable=False),
    )
    op.add_column("recording", sa.Column("question", sa.Text()))
    op.add_column("recording", sa.Column("transcript", sa.Text()))


def downgrade():
    op.drop_column("recording", "transcript")
    op.drop_column("recording", "question")
    op.drop_table("interviewquestion")
