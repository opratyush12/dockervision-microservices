import uuid
from datetime import datetime
from sqlalchemy import String, Boolean, DateTime, Enum as SAEnum, ForeignKey, Float, Integer
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class AlertRule(Base):
    __tablename__ = "alert_rules"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    container_filter: Mapped[str] = mapped_column(String(255), default="*")
    metric: Mapped[str] = mapped_column(
        SAEnum("cpu_pct", "mem_pct", "net_rx", "restart_count", name="alert_metric"),
        nullable=False,
    )
    threshold: Mapped[float] = mapped_column(Float, nullable=False)
    condition: Mapped[str] = mapped_column(
        SAEnum("gt", "lt", "gte", "lte", name="alert_condition"),
        default="gt",
    )
    duration_seconds: Mapped[int] = mapped_column(Integer, default=60)
    action: Mapped[str] = mapped_column(
        SAEnum("notify", "webhook", "email", name="alert_action"),
        default="notify",
    )
    action_target: Mapped[str] = mapped_column(String(512), nullable=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
