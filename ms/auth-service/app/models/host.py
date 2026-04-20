import uuid
from datetime import datetime
from sqlalchemy import String, Boolean, DateTime, Enum as SAEnum, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class DockerHost(Base):
    __tablename__ = "docker_hosts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    type: Mapped[str] = mapped_column(
        SAEnum("socket", "tcp", "tcp_tls", name="host_type"),
        default="socket",
    )
    host: Mapped[str] = mapped_column(String(512), nullable=False)
    tls_cert: Mapped[str] = mapped_column(Text, nullable=True)
    tls_key: Mapped[str] = mapped_column(Text, nullable=True)
    tls_ca: Mapped[str] = mapped_column(Text, nullable=True)
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
