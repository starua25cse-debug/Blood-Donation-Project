"""Initial tables for blood donation platform

Revision ID: 0001_initial_tables
Revises:
Create Date: 2026-11-26 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_tables"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("first_name", sa.String(length=100), nullable=False),
        sa.Column("last_name", sa.String(length=100), nullable=False),
        sa.Column("username", sa.String(length=50), nullable=False),
        sa.Column("email", sa.String(length=180), nullable=False),
        sa.Column("phone", sa.String(length=30), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False, server_default="user"),
        sa.Column("blood_group", sa.String(length=5), nullable=False),
        sa.Column("present_address", sa.String(length=255), nullable=False),
        sa.Column("permanent_address", sa.String(length=255), nullable=False),
        sa.Column(
            "is_available", sa.Boolean(), nullable=False, server_default=sa.true()
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "is_verified", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column("last_donation_date", sa.Date(), nullable=True),
        sa.Column("reset_token_hash", sa.String(length=255), nullable=True),
        sa.Column("reset_token_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_users_id", "users", ["id"])
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_phone", "users", ["phone"], unique=True)
    op.create_index("ix_users_blood_group", "users", ["blood_group"])

    op.create_table(
        "blood_requests",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "requester_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("patient_name", sa.String(length=140), nullable=False),
        sa.Column("blood_group", sa.String(length=5), nullable=False),
        sa.Column("units_needed", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "urgency", sa.String(length=20), nullable=False, server_default="urgent"
        ),
        sa.Column("hospital_name", sa.String(length=180), nullable=False),
        sa.Column("present_address", sa.String(length=255), nullable=False),
        sa.Column("permanent_address", sa.String(length=255), nullable=True),
        sa.Column("contact_phone", sa.String(length=30), nullable=False),
        sa.Column("needed_date", sa.Date(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default="open"
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_blood_requests_id", "blood_requests", ["id"])
    op.create_index(
        "ix_blood_requests_requester_id", "blood_requests", ["requester_id"]
    )
    op.create_index(
        "ix_blood_requests_patient_name", "blood_requests", ["patient_name"]
    )
    op.create_index("ix_blood_requests_blood_group", "blood_requests", ["blood_group"])
    op.create_index("ix_blood_requests_urgency", "blood_requests", ["urgency"])
    op.create_index(
        "ix_blood_requests_hospital_name", "blood_requests", ["hospital_name"]
    )
    op.create_index("ix_blood_requests_needed_date", "blood_requests", ["needed_date"])
    op.create_index("ix_blood_requests_status", "blood_requests", ["status"])

    op.create_table(
        "donation_records",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "donor_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("request_id", sa.Integer(), nullable=True),
        sa.Column("donation_date", sa.Date(), nullable=False),
        sa.Column("location", sa.String(length=180), nullable=False),
        sa.Column("units_donated", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "verified_by_admin", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_donation_records_id", "donation_records", ["id"])
    op.create_index("ix_donation_records_donor_id", "donation_records", ["donor_id"])
    op.create_index(
        "ix_donation_records_request_id", "donation_records", ["request_id"]
    )


def downgrade() -> None:
    op.drop_table("donation_records")
    op.drop_table("blood_requests")
    op.drop_table("users")
