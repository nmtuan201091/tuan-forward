"""backfill demo staff ops scope (P0)

Revision ID: b1f7c2e9a4d0
Revises: a7c9e1d2f3b4
Create Date: 2026-12-30 10:25:00.000000
"""
from typing import Sequence, Union

from alembic import op


revision: str = 'b1f7c2e9a4d0'
down_revision: Union[str, Sequence[str], None] = 'a7c9e1d2f3b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Migration 34afaf... tạo sẵn 2 user demo; a7c9... thêm cột ops_ids mặc định ''.
    # Gán scope ops-export cho tài khoản staff demo để RBAC P0 hoạt động đúng cả trên DB tạo bằng Alembic (PostgreSQL).
    op.execute("UPDATE users SET ops_ids='ops-export' WHERE id='usr-002' AND (ops_ids IS NULL OR ops_ids='')")


def downgrade() -> None:
    # Không xoá scope người dùng khi downgrade (có thể đã được admin chỉnh).
    pass
