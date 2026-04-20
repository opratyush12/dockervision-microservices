"""Initial tables - Revision ID: 001"""
from alembic import op
import sqlalchemy as sa

revision = '001'
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.create_table('users',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('username', sa.String(64), nullable=False, unique=True),
        sa.Column('email', sa.String(255), nullable=False, unique=True),
        sa.Column('hashed_password', sa.String(255), nullable=False),
        sa.Column('role', sa.Enum('admin','operator','viewer', name='user_role'), default='viewer', nullable=False),
        sa.Column('is_active', sa.Boolean, default=True),
        sa.Column('created_at', sa.DateTime),
        sa.Column('last_login', sa.DateTime, nullable=True),
    )
    op.create_table('audit_logs',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('action', sa.String(128), nullable=False),
        sa.Column('target_id', sa.String(128), nullable=True),
        sa.Column('target_name', sa.String(255), nullable=True),
        sa.Column('payload', sa.JSON, nullable=True),
        sa.Column('ip_address', sa.String(64), nullable=True),
        sa.Column('user_agent', sa.Text, nullable=True),
        sa.Column('result', sa.Enum('success','failure', name='audit_result'), default='success'),
        sa.Column('error_message', sa.Text, nullable=True),
        sa.Column('created_at', sa.DateTime),
    )
    op.create_table('docker_hosts',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('name', sa.String(128), nullable=False),
        sa.Column('type', sa.Enum('socket','tcp','tcp_tls', name='host_type'), default='socket'),
        sa.Column('host', sa.String(512), nullable=False),
        sa.Column('tls_cert', sa.Text, nullable=True),
        sa.Column('tls_key', sa.Text, nullable=True),
        sa.Column('tls_ca', sa.Text, nullable=True),
        sa.Column('created_by', sa.String(36), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime),
        sa.Column('is_default', sa.Boolean, default=False),
        sa.Column('is_active', sa.Boolean, default=True),
    )

def downgrade():
    op.drop_table('docker_hosts')
    op.drop_table('audit_logs')
    op.drop_table('users')
