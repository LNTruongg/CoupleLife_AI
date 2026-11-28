"""create_password_reset_otps

Revision ID: 42b3c4d5e6f7
Revises: 31a2b3c4d5e6
Create Date: 2026-11-28 14:20:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector


# revision identifiers, used by Alembic.
revision: str = '42b3c4d5e6f7'
down_revision: Union[str, Sequence[str], None] = '31a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema: Create password_reset_otps table if not exists."""
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    tables = inspector.get_table_names()

    if 'password_reset_otps' not in tables:
        op.create_table(
            'password_reset_otps',
            sa.Column('id', sa.String(length=36), primary_key=True, nullable=False),
            sa.Column('email', sa.String(length=255), nullable=False),
            sa.Column('otp_hash', sa.String(length=64), nullable=False),
            sa.Column('attempts', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('is_used', sa.Boolean(), nullable=False, server_default='false'),
            sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('reset_token_hash', sa.String(length=64), nullable=True),
            sa.Column('reset_token_expires_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('resend_available_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
        )

        with op.batch_alter_table('password_reset_otps', schema=None) as batch_op:
            batch_op.create_index(batch_op.f('ix_password_reset_otps_id'), ['id'], unique=False)
            batch_op.create_index(batch_op.f('ix_password_reset_otps_email'), ['email'], unique=False)
            batch_op.create_index(batch_op.f('ix_password_reset_otps_otp_hash'), ['otp_hash'], unique=False)
            batch_op.create_index(batch_op.f('ix_password_reset_otps_is_used'), ['is_used'], unique=False)
            batch_op.create_index(batch_op.f('ix_password_reset_otps_reset_token_hash'), ['reset_token_hash'], unique=False)
            batch_op.create_index('idx_otp_email_lookup', ['email', 'is_used'], unique=False)
            batch_op.create_index('idx_otp_reset_lookup', ['reset_token_hash', 'is_used'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    tables = inspector.get_table_names()

    if 'password_reset_otps' in tables:
        with op.batch_alter_table('password_reset_otps', schema=None) as batch_op:
            batch_op.drop_index('idx_otp_reset_lookup')
            batch_op.drop_index('idx_otp_email_lookup')
            batch_op.drop_index(batch_op.f('ix_password_reset_otps_reset_token_hash'))
            batch_op.drop_index(batch_op.f('ix_password_reset_otps_is_used'))
            batch_op.drop_index(batch_op.f('ix_password_reset_otps_otp_hash'))
            batch_op.drop_index(batch_op.f('ix_password_reset_otps_email'))
            batch_op.drop_index(batch_op.f('ix_password_reset_otps_id'))

        op.drop_table('password_reset_otps')
