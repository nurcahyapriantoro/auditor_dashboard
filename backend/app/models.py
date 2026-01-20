from sqlalchemy import Column, Integer, String, Text, Enum, Date, TIMESTAMP, text, Index, Boolean, JSON
from datetime import date
from sqlalchemy.orm import Mapped, mapped_column, synonym
from .database import Base

risk_level_enum = Enum('Low', 'Medium', 'High', name='risk_level_enum')
status_enum = Enum('Open', 'Closed', name='status_enum')
notification_level_enum = Enum('info', 'success', 'warning', 'error', name='notification_level_enum')


class AuditFinding(Base):
    __tablename__ = 'audit_findings'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    finding_code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    directorate: Mapped[str] = mapped_column(String(100), nullable=False)
    pic_name: Mapped[str | None] = mapped_column(Text, nullable=True)
    pic_details = Column(JSON, nullable=True)
    issue_title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    origin: Mapped[str | None] = mapped_column(String(150), nullable=True)
    recommendation_category: Mapped[str | None] = mapped_column(String(255), nullable=True)
    issue_category: Mapped[str | None] = mapped_column(String(255), nullable=True)
    assignment_period: Mapped[str | None] = mapped_column(String(100), nullable=True)
    assignment_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    company: Mapped[str | None] = mapped_column(String(150), nullable=True)
    function: Mapped[str | None] = mapped_column(String(150), nullable=True)
    risk_level = Column(risk_level_enum, nullable=False, server_default=text("'Medium'"))
    status = Column(status_enum, nullable=False, server_default=text("'Open'"))
    finding_date: Mapped[date] = mapped_column(Date, nullable=False)
    deadline_date = Column(Date, nullable=True)
    aging_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    remaining_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at = Column(TIMESTAMP, server_default=text('CURRENT_TIMESTAMP'))
    updated_at = Column(TIMESTAMP, server_default=text('CURRENT_TIMESTAMP'), server_onupdate=text('CURRENT_TIMESTAMP'))

    deadline = synonym('deadline_date')

    __table_args__ = (
        Index('idx_directorate', 'directorate'),
        Index('idx_status', 'status'),
        Index('idx_risk_level', 'risk_level'),
        Index('idx_deadline_date', 'deadline_date'),
    )


class AuditFindingLog(Base):
    __tablename__ = 'audit_finding_logs'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    finding_code: Mapped[str] = mapped_column(String(50), nullable=False)
    action: Mapped[str] = mapped_column(String(50), nullable=False)
    details = Column(JSON, nullable=True)
    performed_by: Mapped[str] = mapped_column(String(100), nullable=False, default='system')
    created_at = Column(TIMESTAMP, server_default=text('CURRENT_TIMESTAMP'))

    __table_args__ = (
        Index('idx_logs_finding_code', 'finding_code'),
    )


class Notification(Base):
    __tablename__ = 'notifications'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(150), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    level = Column(notification_level_enum, nullable=False, server_default=text("'info'"))
    is_read = Column(Boolean, nullable=False, server_default=text('0'))
    created_at = Column(TIMESTAMP, server_default=text('CURRENT_TIMESTAMP'))


class UploadEvent(Base):
    __tablename__ = 'upload_events'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    uploaded_at = Column(TIMESTAMP, server_default=text('CURRENT_TIMESTAMP'))

    __table_args__ = (
        Index('idx_upload_events_uploaded_at', 'uploaded_at'),
    )
