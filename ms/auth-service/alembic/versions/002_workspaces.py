"""Add workspace tables

Revision ID: 002
Revises: 001
Create Date: 2024-01-02
"""
from alembic import op
import sqlalchemy as sa

revision = '002'
down_revision = '001'
branch_labels = None
depends_on = None

def upgrade():
    op.add_column('users', sa.Column('is_platform_admin', sa.Boolean, default=False, nullable=True))

    op.create_table('workspaces',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('name', sa.String(128), nullable=False),
        sa.Column('slug', sa.String(64), unique=True, nullable=False),
        sa.Column('description', sa.Text, nullable=True),
        sa.Column('owner_id', sa.String(36), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('docker_host', sa.String(512), default='tcp://host.docker.internal:2375'),
        sa.Column('is_active', sa.Boolean, default=True),
        sa.Column('created_at', sa.DateTime),
    )
    op.create_index('ix_workspaces_slug', 'workspaces', ['slug'])

    op.create_table('workspace_members',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('workspace_id', sa.String(36), sa.ForeignKey('workspaces.id'), nullable=False),
        sa.Column('user_id', sa.String(36), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('role', sa.Enum('admin', 'operator', 'viewer', name='member_role'), default='viewer', nullable=False),
        sa.Column('joined_at', sa.DateTime),
    )
    op.create_index('ix_wm_workspace_id', 'workspace_members', ['workspace_id'])
    op.create_index('ix_wm_user_id', 'workspace_members', ['user_id'])

    op.create_table('invitations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('workspace_id', sa.String(36), sa.ForeignKey('workspaces.id'), nullable=False),
        sa.Column('email', sa.String(255), nullable=False),
        sa.Column('role', sa.String(32), default='viewer'),
        sa.Column('token', sa.String(128), unique=True, nullable=False),
        sa.Column('invited_by', sa.String(36), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime),
        sa.Column('expires_at', sa.DateTime, nullable=True),
        sa.Column('accepted', sa.Boolean, default=False),
    )
    op.create_index('ix_invitations_token', 'invitations', ['token'])

def downgrade():
    op.drop_table('invitations')
    op.drop_table('workspace_members')
    op.drop_table('workspaces')
    op.drop_column('users', 'is_platform_admin')
