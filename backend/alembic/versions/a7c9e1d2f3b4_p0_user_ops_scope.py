"""P0 data scope: users.ops_ids

Revision ID: a7c9e1d2f3b4
Revises: 5e7f8855d5ab
Create Date: 2026-12-29 18:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a7c9e1d2f3b4'
down_revision: Union[str, Sequence[str], None] = '5e7f8855d5ab'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('ops_ids', sa.String(length=200), server_default='', nullable=False))


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('ops_ids')
