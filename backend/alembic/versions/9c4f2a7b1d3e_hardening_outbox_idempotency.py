"""hardening outbox and idempotency

Revision ID: 9c4f2a7b1d3e
Revises: de6984919532
Create Date: 2026-12-28 00:20:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '9c4f2a7b1d3e'
down_revision: Union[str, Sequence[str], None] = 'de6984919532'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'workflow_event_outbox',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('event', sa.String(length=80), nullable=False),
        sa.Column('entity_type', sa.String(length=40), nullable=False),
        sa.Column('entity_id', sa.String(length=80), nullable=False),
        sa.Column('context', sa.JSON(), server_default=sa.text("'{}'"), nullable=False),
        sa.Column('actor', sa.JSON(), server_default=sa.text("'{}'"), nullable=False),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('attempts', sa.Integer(), nullable=False),
        sa.Column('last_error', sa.Text(), nullable=False),
        sa.Column('created_at', sa.String(length=30), nullable=False),
        sa.Column('processed_at', sa.String(length=30), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_workflow_event_outbox_event', 'workflow_event_outbox', ['event'], unique=False)
    op.create_index('ix_workflow_event_outbox_status', 'workflow_event_outbox', ['status'], unique=False)

    op.create_table(
        'idempotency_keys',
        sa.Column('key', sa.String(length=120), nullable=False),
        sa.Column('user_id', sa.String(length=60), nullable=False),
        sa.Column('method', sa.String(length=10), nullable=False),
        sa.Column('path', sa.String(length=300), nullable=False),
        sa.Column('request_hash', sa.String(length=64), nullable=False),
        sa.Column('status_code', sa.Integer(), nullable=False),
        sa.Column('response', sa.JSON(), server_default=sa.text("'{}'"), nullable=False),
        sa.Column('created_at', sa.String(length=30), nullable=False),
        sa.PrimaryKeyConstraint('key'),
    )


def downgrade() -> None:
    op.drop_table('idempotency_keys')
    op.drop_index('ix_workflow_event_outbox_status', table_name='workflow_event_outbox')
    op.drop_index('ix_workflow_event_outbox_event', table_name='workflow_event_outbox')
    op.drop_table('workflow_event_outbox')
