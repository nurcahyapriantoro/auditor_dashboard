from pydantic import BaseModel
from datetime import date, datetime
from typing import Literal, Optional, Dict, Any, List


class AuditFindingBase(BaseModel):
    finding_code: str
    directorate: str
    issue_title: str
    description: Optional[str] = None
    pic_name: Optional[str] = None
    pic_details: Optional[List[Dict[str, Any]]] = None
    assignment_name: Optional[str] = None
    assignment_period: Optional[str] = None
    origin: Optional[str] = None
    recommendation_category: Optional[str] = None
    issue_category: Optional[str] = None
    company: Optional[str] = None
    function: Optional[str] = None
    risk_level: Literal['Low', 'Medium', 'High']
    status: Literal['Open', 'Closed']
    finding_date: date
    deadline_date: Optional[date] = None
    remaining_days: Optional[int] = None


class AuditFindingItem(AuditFindingBase):
    aging_days: Optional[int] = None


class AuditFindingUpdate(BaseModel):
    directorate: Optional[str] = None
    issue_title: Optional[str] = None
    description: Optional[str] = None
    pic_name: Optional[str] = None
    pic_details: Optional[List[Dict[str, Any]]] = None
    assignment_name: Optional[str] = None
    assignment_period: Optional[str] = None
    origin: Optional[str] = None
    recommendation_category: Optional[str] = None
    issue_category: Optional[str] = None
    company: Optional[str] = None
    function: Optional[str] = None
    risk_level: Optional[Literal['Low', 'Medium', 'High']] = None
    status: Optional[Literal['Open', 'Closed']] = None
    deadline_date: Optional[date | None] = None
    performed_by: Optional[str] = None


class AuditFindingLogItem(BaseModel):
    id: int
    finding_code: str
    action: str
    details: Dict[str, Any]
    performed_by: str
    created_at: datetime


class NotificationItem(BaseModel):
    id: int
    title: str
    message: str
    level: Literal['info', 'success', 'warning', 'error']
    is_read: bool
    created_at: datetime

class DashboardStats(BaseModel):
    total_findings: int
    completion_rate: float
    critical_overdue: int
    high_risk_open: int
    last_updated_at: datetime | None = None
    last_uploaded_filename: str | None = None

class FindingsListResponse(BaseModel):
    total: int
    total_pages: int
    page: int
    limit: int
    items: list[AuditFindingItem]


class FindingsFilterOptions(BaseModel):
    directorates: List[str]
    statuses: List[str]
    risk_levels: List[str]
    origins: List[str]
    companies: List[str]
    assignment_names: List[str]
    assignment_periods: List[str]
    functions: List[str]
    pics: List[str]
