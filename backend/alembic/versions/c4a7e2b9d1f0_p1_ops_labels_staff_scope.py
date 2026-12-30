"""P1 rename generic operation labels + default demo staff export/import scope

Revision ID: c4a7e2b9d1f0
Revises: e9d521855a18
Create Date: 2026-12-30 15:10:00.000000
"""
from typing import Sequence, Union

from alembic import op


revision: str = 'c4a7e2b9d1f0'
down_revision: Union[str, Sequence[str], None] = 'e9d521855a18'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Nhãn mảng vận hành chung chung, bỏ tuyến US/EU/CN/KR khỏi tên hiển thị
    op.execute("UPDATE operations SET name='Vận hành Xuất khẩu', short_name='Xuất khẩu', hub='Cảng đi → Cảng đến', status_label='Theo dõi lô xuất khẩu' WHERE id='ops-export'")
    op.execute("UPDATE operations SET name='Vận hành Nhập khẩu', short_name='Nhập khẩu', hub='Cảng đi → Cảng đến', status_label='Theo dõi lô nhập khẩu' WHERE id='ops-import'")
    op.execute("UPDATE operations SET name='Vận hành Nội địa', short_name='Nội địa', hub='Kho / cảng → Kho / khách hàng', status_label='Theo dõi vận chuyển nội địa' WHERE id='ops-domestic'")
    # Tài khoản staff demo mặc định được giao cả Xuất khẩu + Nhập khẩu (không ghi đè nếu admin đã tùy chỉnh)
    op.execute("UPDATE users SET ops_ids='ops-export,ops-import' WHERE id='usr-002' AND ops_ids='ops-export'")


def downgrade() -> None:
    op.execute("UPDATE users SET ops_ids='ops-export' WHERE id='usr-002' AND ops_ids='ops-export,ops-import'")
