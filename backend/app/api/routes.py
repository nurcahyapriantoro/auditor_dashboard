import io
import logging
import os
from datetime import datetime, date
from typing import Any, Dict, Optional

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, Request, Response
from pydantic import BaseModel
from sqlalchemy import func, select, text
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AuditFinding, AuditFindingLog, Notification, UploadEvent
from app.schemas import (
    AuditFindingItem,
    AuditFindingLogItem,
    AuditFindingUpdate,
    DashboardStats,
    FindingsFilterOptions,
    FindingsListResponse,
    NotificationItem,
)
from app.services.data_processing import (
    IDEAGEN_SHEET_NAME,
    _clean_and_normalize_df,
    _determine_quarter_cutoff,
)
from app.security import auth as acc_auth
from app.utils.cache import _get_redis_client
from app.utils.parsers import _maybe_parse_json, _parse_iso_date_safe

router = APIRouter()

logger = logging.getLogger("acc.api")


@router.get("/health")
def health():
    return {"status": "ok"}


class AdminLoginRequest(BaseModel):
    username: str
    password: str


@router.post("/api/v1/auth/login")
def admin_login(payload: AdminLoginRequest, response: Response):
    if not acc_auth.auth_enabled():
        raise HTTPException(status_code=404, detail="Auth is disabled")
    if not acc_auth.auth_is_configured():
        raise HTTPException(
            status_code=500,
            detail="Server authentication is not configured. Set ACC_JWT_SECRET and admin credentials env vars.",
        )

    if not acc_auth.verify_admin_credentials(payload.username, payload.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")

    token = acc_auth.create_access_token(subject=payload.username)
    response.set_cookie(
        key=acc_auth.cookie_name(),
        value=token,
        httponly=True,
        secure=acc_auth.cookie_secure(),
        samesite=acc_auth.cookie_samesite(),
        max_age=acc_auth.token_ttl_minutes() * 60,
        path="/",
    )
    return {"username": payload.username}


@router.post("/api/v1/auth/logout")
def admin_logout(response: Response):
    if not acc_auth.auth_enabled():
        raise HTTPException(status_code=404, detail="Auth is disabled")
    response.delete_cookie(key=acc_auth.cookie_name(), path="/")
    return {"ok": True}


@router.get("/api/v1/auth/me")
def admin_me(request: Request):
    if not acc_auth.auth_enabled():
        raise HTTPException(status_code=404, detail="Auth is disabled")
    token = request.cookies.get(acc_auth.cookie_name())
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = acc_auth.decode_access_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return {"username": payload.get("sub", "")}


@router.post("/api/v1/upload")
async def upload_audit_data(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    filename = file.filename or ""
    if not filename.endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="File must be .xlsx")

    max_mb = int(os.getenv("ACC_MAX_UPLOAD_MB", "25"))
    max_bytes = max_mb * 1024 * 1024
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                raise HTTPException(status_code=413, detail=f"File too large (max {max_mb} MB)")
        except ValueError:
            pass

    try:
        buffer = io.BytesIO()
        total = 0
        while True:
            chunk = await file.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise HTTPException(status_code=413, detail=f"File too large (max {max_mb} MB)")
            buffer.write(chunk)
        buffer.seek(0)
        try:
            df = pd.read_excel(buffer, sheet_name=IDEAGEN_SHEET_NAME, engine="openpyxl", header=None)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Excel file must contain sheet '{IDEAGEN_SHEET_NAME}'") from exc

        df = _clean_and_normalize_df(df)

        rows = []

        def _optional_value(series_value):
            if series_value is None:
                return None
            if isinstance(series_value, (list, dict)):
                return series_value
            if isinstance(series_value, float) and pd.isna(series_value):
                return None
            try:
                if pd.isna(series_value):
                    return None
            except TypeError:
                pass
            if isinstance(series_value, str):
                stripped = series_value.strip()
                return stripped if stripped else None
            return series_value

        for _, row in df.iterrows():
            deadline_value = row.get("deadline_date")
            if isinstance(deadline_value, float) and pd.isna(deadline_value):
                deadline_value = None

            aging_val = row.get("aging_days")
            if aging_val is None or (isinstance(aging_val, float) and pd.isna(aging_val)):
                aging_val = 0

            remaining_val = row.get("remaining_days")
            remaining_days_value: Optional[int]
            if remaining_val is None:
                remaining_days_value = None
            else:
                try:
                    if pd.isna(remaining_val):
                        remaining_days_value = None
                    else:
                        remaining_days_value = int(remaining_val)
                except TypeError:
                    remaining_days_value = int(remaining_val)
                except ValueError:
                    remaining_days_value = None

            raw_pic_details = row.get("pic_details")
            pic_details_value = None
            if raw_pic_details is not None:
                if isinstance(raw_pic_details, list):
                    pic_details_value = raw_pic_details
                elif isinstance(raw_pic_details, dict):
                    pic_details_value = raw_pic_details
                else:
                    try:
                        if pd.isna(raw_pic_details):
                            pic_details_value = None
                        else:
                            pic_details_value = raw_pic_details
                    except TypeError:
                        pic_details_value = raw_pic_details

            rows.append({
                "finding_code": row["finding_code"],
                "directorate": row["directorate"],
                "pic_name": _optional_value(row.get("pic_name")),
                "pic_details": pic_details_value,
                "issue_title": row["issue_title"],
                "description": _optional_value(row.get("description")),
                "origin": _optional_value(row.get("origin")),
                "recommendation_category": _optional_value(row.get("recommendation_category")),
                "issue_category": _optional_value(row.get("issue_category")),
                "assignment_period": _optional_value(row.get("assignment_period")),
                "assignment_name": _optional_value(row.get("assignment_name")),
                "company": _optional_value(row.get("company")),
                "function": _optional_value(row.get("function")),
                "risk_level": row["risk_level"],
                "status": row["status"],
                "finding_date": row["finding_date"],
                "deadline_date": deadline_value,
                "aging_days": int(aging_val),
                "remaining_days": remaining_days_value,
            })

            safe_filename = os.path.basename(filename) if filename else ""
            logger.info(
                "Upload parsed successfully; resetting existing data and importing %s rows (file=%s)",
                len(rows),
                safe_filename or "unknown",
            )

        # Reset data on re-upload: only do this AFTER the Excel has been fully parsed/validated.
        # Keep it transactional (DELETE, not TRUNCATE) so failures won't wipe existing data.
        try:
            db.execute(text("DELETE FROM audit_finding_logs"))
        except Exception:
            # Table might not exist in some deployments; keep going.
            pass
        try:
            db.execute(text("DELETE FROM notifications"))
        except Exception:
            pass

        db.execute(text("DELETE FROM audit_findings"))

        stmt = mysql_insert(AuditFinding)
        db.execute(stmt, rows)

        if safe_filename:
            db.add(UploadEvent(filename=safe_filename))
        db.commit()

        # Best-effort cache busting: metrics endpoint caches results in Redis (if configured).
        try:
            client = _get_redis_client()
            if client:
                for key in client.scan_iter(match="metrics:*"):
                    try:
                        client.delete(key)
                    except Exception:
                        continue
        except Exception:
            pass

        return {"status": "success", "rows_processed": len(rows), "reset": True, "filename": safe_filename}
    except HTTPException:
        db.rollback()
        raise
    except ValueError as ve:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        db.rollback()
        logger.exception("Upload failed")
        raise HTTPException(status_code=500, detail="Upload failed")


@router.get("/api/v1/stats", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db)):
    total = db.execute(select(func.count()).select_from(AuditFinding)).scalar_one()

    closed = db.execute(select(func.count()).where(AuditFinding.status == text("'Closed'"))).scalar_one()

    completion_rate = float(closed) / float(total) * 100 if total else 0.0

    critical_overdue_sql = text(
        """
        SELECT COUNT(*) FROM audit_findings
        WHERE risk_level = 'High'
          AND DATEDIFF(NOW(), finding_date) > 60
        """
    )
    critical_overdue = db.execute(critical_overdue_sql).scalar_one()

    high_risk_open = db.execute(
        text("SELECT COUNT(*) FROM audit_findings WHERE risk_level='High' AND status='Open'")
    ).scalar_one()

    last_upload: Optional[UploadEvent] = None
    try:
        last_upload = (
            db.execute(select(UploadEvent).order_by(UploadEvent.uploaded_at.desc()).limit(1))
            .scalars()
            .first()
        )
    except Exception:
        last_upload = None

    if last_upload:
        last_updated = last_upload.uploaded_at
    else:
        last_updated = db.execute(
            text("SELECT MAX(updated_at) FROM audit_findings")
        ).scalar_one()

    return DashboardStats(
        total_findings=total,
        completion_rate=round(completion_rate, 2),
        critical_overdue=critical_overdue,
        high_risk_open=high_risk_open,
        last_updated_at=last_updated,
        last_uploaded_filename=(last_upload.filename if last_upload else None),
    )


@router.get("/api/v1/findings", response_model=FindingsListResponse)
def get_findings_list(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=200),
    search: Optional[str] = Query(None, description="Keyword search in finding_code, issue_title"),
    directorate_filter: Optional[str] = Query(None, description="Filter by directorate"),
    status_filter: Optional[str] = Query(None, description="Filter by status: Open or Closed"),
    risk_filter: Optional[str] = Query(None, description="Filter by risk level"),
    origin_filter: Optional[str] = Query(None, description="Filter by origin"),
    company_filter: Optional[str] = Query(None, description="Filter by company"),
    assignment_name_filter: Optional[str] = Query(None, description="Filter by assignment name"),
    assignment_period_filter: Optional[str] = Query(None, description="Filter by assignment period"),
    function_filter: Optional[str] = Query(None, description="Filter by function"),
    pic_filter: Optional[str] = Query(None, description="Filter by PIC name"),
    start_date: Optional[str] = Query(None, description="Filter finding_date >= YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="Filter finding_date <= YYYY-MM-DD"),
    db: Session = Depends(get_db),
):
    offset = (page - 1) * limit

    where_clauses = []
    params: dict[str, object] = {"limit": limit, "offset": offset}

    if search:
        where_clauses.append("(finding_code LIKE :search OR issue_title LIKE :search)")
        params["search"] = f"%{search}%"
    if directorate_filter:
        where_clauses.append("directorate = :directorate")
        params["directorate"] = directorate_filter
    if status_filter:
        if status_filter not in ("Open", "Closed"):
            raise HTTPException(status_code=400, detail="status_filter must be 'Open' or 'Closed'")
        where_clauses.append("status = :status")
        params["status"] = status_filter
    if risk_filter:
        allowed_risks = {"Low", "Medium", "High", "Critical"}
        normalized = risk_filter.title()
        if normalized not in allowed_risks:
            raise HTTPException(status_code=400, detail="risk_filter must be one of Low, Medium, High, Critical")
        where_clauses.append("risk_level = :risk_level")
        params["risk_level"] = normalized
    if origin_filter:
        where_clauses.append("origin = :origin")
        params["origin"] = origin_filter
    if company_filter:
        where_clauses.append("company = :company")
        params["company"] = company_filter
    if assignment_name_filter:
        where_clauses.append("assignment_name = :assignment_name")
        params["assignment_name"] = assignment_name_filter
    if assignment_period_filter:
        where_clauses.append("assignment_period = :assignment_period")
        params["assignment_period"] = assignment_period_filter
    if function_filter:
        where_clauses.append("`function` = :function")
        params["function"] = function_filter
    if pic_filter:
        where_clauses.append("pic_name LIKE :pic_name")
        params["pic_name"] = f"%{pic_filter}%"
    if start_date:
        where_clauses.append("finding_date >= :start_date")
        params["start_date"] = start_date
    if end_date:
        where_clauses.append("finding_date <= :end_date")
        params["end_date"] = end_date

    where_sql = " WHERE " + " AND ".join(where_clauses) if where_clauses else ""

    total_sql = text(f"SELECT COUNT(*) FROM audit_findings{where_sql}")
    total = db.execute(total_sql, params).scalar_one()

    rows_sql = text(
        f"""
           SELECT id, finding_code, directorate, issue_title, description, pic_name, pic_details,
               origin, recommendation_category, issue_category, assignment_period, assignment_name,
               company, `function`, risk_level, status, finding_date, deadline_date, remaining_days, aging_days
        FROM audit_findings
        {where_sql}
        ORDER BY finding_date DESC
        LIMIT :limit OFFSET :offset
        """
    )
    rows = db.execute(rows_sql, params).mappings().all()

    items = [
        AuditFindingItem(
            finding_code=r["finding_code"],
            directorate=r["directorate"],
            issue_title=r["issue_title"],
            description=r.get("description"),
            pic_name=r.get("pic_name"),
            pic_details=_maybe_parse_json(r.get("pic_details")),
            origin=r.get("origin"),
            recommendation_category=r.get("recommendation_category"),
            issue_category=r.get("issue_category"),
            assignment_period=r.get("assignment_period"),
            assignment_name=r.get("assignment_name"),
            company=r.get("company"),
            function=r.get("function"),
            risk_level=r["risk_level"],
            status=r["status"],
            finding_date=r["finding_date"],
            deadline_date=r.get("deadline_date"),
            remaining_days=r.get("remaining_days"),
            aging_days=r.get("aging_days"),
        )
        for r in rows
    ]

    total_pages = (total + limit - 1) // limit if limit else 1
    return FindingsListResponse(total=total, total_pages=total_pages, page=page, limit=limit, items=items)


@router.get("/api/v1/metrics")
def get_metrics(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Aggregations for charts: aging buckets and directorate counts."""
    try:
        def _validate_date(label: str, value: Optional[str]):
            if not value:
                return None
            try:
                return datetime.strptime(value, "%Y-%m-%d").date()
            except ValueError:
                raise HTTPException(status_code=400, detail=f"Invalid {label}: expected YYYY-MM-DD")

        start_dt = _validate_date("start_date", start_date)
        end_dt = _validate_date("end_date", end_date)
        if start_dt and end_dt and start_dt > end_dt:
            raise HTTPException(status_code=400, detail="start_date cannot be after end_date")

        if status_filter and status_filter not in ("Open", "Closed"):
            raise HTTPException(status_code=400, detail="status_filter must be 'Open' or 'Closed'")

        where_clauses = []
        params: dict[str, object] = {}
        if start_dt:
            where_clauses.append("finding_date >= :start_date")
            params["start_date"] = start_dt
        if end_dt:
            where_clauses.append("finding_date <= :end_date")
            params["end_date"] = end_dt
        if status_filter:
            where_clauses.append("status = :status")
            params["status"] = status_filter
        if directorate_filter:
            where_clauses.append("directorate = :directorate")
            params["directorate"] = directorate_filter
        where_sql = " WHERE " + " AND ".join(where_clauses) if where_clauses else ""

        cache_key = f"metrics:{start_date}:{end_date}:{status_filter}:{directorate_filter}"
        client = _get_redis_client()
        if client:
            try:
                cached = client.get(cache_key)
            except Exception:
                cached = None
            if cached:
                import json
                return json.loads(cached)

        aging_sql = text(
            f"""
            SELECT
              SUM(CASE WHEN remaining_days IS NOT NULL AND remaining_days < 30 THEN 1 ELSE 0 END) AS lt_30,
              SUM(CASE WHEN remaining_days IS NOT NULL AND remaining_days >= 30 AND remaining_days <= 60 THEN 1 ELSE 0 END) AS bt_30_60,
              SUM(CASE WHEN remaining_days IS NOT NULL AND remaining_days > 60 THEN 1 ELSE 0 END) AS gt_60
            FROM audit_findings
            {where_sql}
            """
        )
        lt_30, bt_30_60, gt_60 = db.execute(aging_sql, params).one()

        dir_rows = db.execute(
            text(f"SELECT directorate, COUNT(*) AS cnt FROM audit_findings{where_sql} GROUP BY directorate"),
            params,
        ).mappings().all()
        directorate_counts = {r["directorate"]: int(r["cnt"] or 0) for r in dir_rows}

        result = {
            "aging_buckets": {
                "<30 Days": int(lt_30 or 0),
                "30-60 Days": int(bt_30_60 or 0),
                ">60 Days": int(gt_60 or 0),
            },
            "directorate_counts": directorate_counts,
            "filters": {
                "start_date": start_date,
                "end_date": end_date,
                "status": status_filter,
                "directorate": directorate_filter,
            },
            "generated_at": datetime.utcnow().isoformat() + "Z",
        }

        if client:
            try:
                import json
                client.setex(cache_key, 60, json.dumps(result))
            except Exception:
                pass

        return result
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Metrics failed")
        raise HTTPException(status_code=500, detail="Metrics failed")


def _serialize_value(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def _build_findings_filters_where(
    *,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    date_column: str = "finding_date",
) -> tuple[str, dict[str, object]]:
    """Build a WHERE clause and bound params for audit_findings filters.

    - start/end date are interpreted as YYYY-MM-DD
    - status_filter must be Open/Closed
    - directorate_filter is an exact match

    date_column lets endpoints apply the same date filters to different date fields
    (e.g., finding_date vs updated_at).
    """

    def _validate_date(label: str, value: Optional[str]) -> Optional[date]:
        if not value:
            return None
        try:
            return datetime.strptime(value, "%Y-%m-%d").date()
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid {label}: expected YYYY-MM-DD")

    start_dt = _validate_date("start_date", start_date)
    end_dt = _validate_date("end_date", end_date)
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(status_code=400, detail="start_date cannot be after end_date")

    if status_filter and status_filter not in ("Open", "Closed"):
        raise HTTPException(status_code=400, detail="status_filter must be 'Open' or 'Closed'")

    where_clauses: list[str] = []
    params: dict[str, object] = {}

    if start_dt:
        where_clauses.append(f"{date_column} >= :start_date")
        params["start_date"] = start_dt
    if end_dt:
        where_clauses.append(f"{date_column} <= :end_date")
        params["end_date"] = end_dt
    if status_filter:
        where_clauses.append("status = :status")
        params["status"] = status_filter
    if directorate_filter:
        where_clauses.append("directorate = :directorate")
        params["directorate"] = directorate_filter

    where_sql = " WHERE " + " AND ".join(where_clauses) if where_clauses else ""
    return where_sql, params


@router.get("/api/v1/analytics/aging-profile-details")
def get_aging_profile_details(
    bucket: str = Query(..., description="One of: <30 Days, 30-60 Days, >60 Days"),
    start_date: Optional[str] = Query(None, description="Filter finding_date >= YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="Filter finding_date <= YYYY-MM-DD"),
    status_filter: Optional[str] = Query(None, description="Filter by status: Open or Closed"),
    directorate_filter: Optional[str] = Query(None, description="Filter by directorate"),
    limit: int = Query(200, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    """Drill-down for the 'Aging Profile' donut.

    IMPORTANT: This bucket logic matches /api/v1/metrics (remaining_days-based), not aging_days.
    - '<30 Days'   -> remaining_days IS NOT NULL AND remaining_days < 30
    - '30-60 Days' -> remaining_days IS NOT NULL AND remaining_days BETWEEN 30 AND 60
    - '>60 Days'   -> remaining_days IS NOT NULL AND remaining_days > 60
    """

    allowed = {"<30 Days", "30-60 Days", ">60 Days"}
    if bucket not in allowed:
        raise HTTPException(status_code=400, detail="bucket must be one of: <30 Days, 30-60 Days, >60 Days")

    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )

    bucket_clause = ""
    if bucket == "<30 Days":
        bucket_clause = "remaining_days IS NOT NULL AND remaining_days < 30"
    elif bucket == "30-60 Days":
        bucket_clause = "remaining_days IS NOT NULL AND remaining_days >= 30 AND remaining_days <= 60"
    else:
        bucket_clause = "remaining_days IS NOT NULL AND remaining_days > 60"

    conjunction = " AND " if where_sql else " WHERE "
    where_sql = f"{where_sql}{conjunction}{bucket_clause}"

    total_sql = text(f"SELECT COUNT(*) FROM audit_findings{where_sql}")
    total = int(db.execute(total_sql, params).scalar_one() or 0)

    rows_sql = text(
        f"""
        SELECT finding_code, directorate, issue_title, pic_name, pic_details,
               risk_level, status, finding_date, deadline_date, remaining_days, aging_days
        FROM audit_findings
        {where_sql}
        ORDER BY remaining_days ASC, aging_days DESC
        LIMIT :limit
        """
    )
    params_with_limit = dict(params)
    params_with_limit["limit"] = limit
    rows = db.execute(rows_sql, params_with_limit).mappings().all()

    items: list[Dict[str, Any]] = []
    for r in rows:
        items.append(
            {
                "finding_code": r.get("finding_code"),
                "directorate": r.get("directorate"),
                "issue_title": r.get("issue_title"),
                "pic_name": r.get("pic_name"),
                "pic_details": _maybe_parse_json(r.get("pic_details")),
                "risk_level": r.get("risk_level"),
                "status": r.get("status"),
                "finding_date": _serialize_value(r.get("finding_date")),
                "deadline_date": _serialize_value(r.get("deadline_date")),
                "remaining_days": r.get("remaining_days"),
                "aging_days": r.get("aging_days"),
            }
        )

    return {
        "bucket": bucket,
        "total": total,
        "limit": limit,
        "items": items,
        "filters": {
            "start_date": start_date,
            "end_date": end_date,
            "status": status_filter,
            "directorate": directorate_filter,
        },
        "generated_at": datetime.utcnow().isoformat() + "Z",
    }


@router.get("/api/v1/analytics/directorate-details")
def get_directorate_details(
    directorate: str = Query(..., min_length=1),
    start_date: Optional[str] = Query(None, description="Filter finding_date >= YYYY-MM-DD"),
    end_date: Optional[str] = Query(None, description="Filter finding_date <= YYYY-MM-DD"),
    bucket: Optional[str] = Query(
        None,
        description="Remaining-days bucket filter for Open findings. Supported: lt30, 30-60, gt60 (or <30, 30–60, >60).",
    ),
    limit: int = Query(250, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """Drill-down details for a specific directorate.

    Returns only Open findings. Also returns per-PIC aggregates derived from pic_details
    (preferred) or pic_name (fallback).
    """

    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=None,
        directorate_filter=None,
        date_column="finding_date",
    )
    params["directorate"] = directorate
    params["limit"] = limit

    bucket_condition = ""
    normalized_bucket: Optional[str] = None
    if bucket is not None:
        normalized_bucket = str(bucket).strip().lower()
        if normalized_bucket in ("", "all"):
            normalized_bucket = None
        elif normalized_bucket in ("lt30", "<30", "under30", "less30"):
            normalized_bucket = "lt30"
            bucket_condition = " AND remaining_days IS NOT NULL AND remaining_days < 30"
        elif normalized_bucket in ("30-60", "30_60", "30to60", "30–60"):
            normalized_bucket = "30-60"
            bucket_condition = " AND remaining_days IS NOT NULL AND remaining_days >= 30 AND remaining_days <= 60"
        elif normalized_bucket in ("gt60", ">60", "over60", "more60"):
            normalized_bucket = "gt60"
            bucket_condition = " AND remaining_days IS NOT NULL AND remaining_days > 60"
        else:
            raise HTTPException(status_code=400, detail="Invalid bucket. Use: lt30, 30-60, gt60")

    conjunction = " AND " if where_sql else " WHERE "
    where_sql = f"{where_sql}{conjunction}status = 'Open' AND directorate = :directorate{bucket_condition}"

    sql = text(
        f"""
         SELECT finding_code, directorate, issue_title, risk_level, status,
             finding_date, deadline_date, aging_days, remaining_days, pic_name, pic_details
        FROM audit_findings
        {where_sql}
        ORDER BY aging_days DESC
        LIMIT :limit
        """
    )
    rows = db.execute(sql, params).mappings().all()

    findings: list[Dict[str, Any]] = []
    pic_agg: Dict[str, Dict[str, Any]] = {}

    for row in rows:
        aging_days = int(row.get("aging_days") or 0)
        risk_level = row.get("risk_level")

        pic_names: list[str] = []
        details = _maybe_parse_json(row.get("pic_details"))
        if isinstance(details, list):
            for detail in details:
                try:
                    name = str(detail.get("name", "")).strip()
                except Exception:
                    name = ""
                if name:
                    pic_names.append(name)
        else:
            fallback = row.get("pic_name")
            if fallback:
                pic_names.extend([p.strip() for p in str(fallback).split(",") if p and str(p).strip()])

        # De-dup while preserving order
        unique_pic_names: list[str] = []
        seen: set[str] = set()
        for name in pic_names:
            key = name.casefold()
            if key in seen:
                continue
            seen.add(key)
            unique_pic_names.append(name)

        finding_date = _parse_iso_date_safe(row.get("finding_date"))
        deadline_date = _parse_iso_date_safe(row.get("deadline_date"))

        findings.append(
            {
                "finding_code": row.get("finding_code"),
                "issue_title": row.get("issue_title"),
                "risk_level": risk_level,
                "status": row.get("status"),
                "finding_date": finding_date.isoformat() if finding_date else None,
                "deadline_date": deadline_date.isoformat() if deadline_date else None,
                "aging_days": aging_days,
                "remaining_days": row.get("remaining_days"),
                "pics": unique_pic_names,
            }
        )

        for pic in unique_pic_names or ["Unassigned"]:
            rec = pic_agg.setdefault(
                pic,
                {
                    "pic": pic,
                    "open_findings": 0,
                    "high_risk_open": 0,
                    "avg_aging": 0.0,
                    "max_aging": 0,
                    "_sum_aging": 0,
                },
            )
            rec["open_findings"] += 1
            rec["_sum_aging"] += aging_days
            rec["max_aging"] = max(int(rec["max_aging"] or 0), aging_days)
            if risk_level == "High":
                rec["high_risk_open"] += 1

    pics: list[Dict[str, Any]] = []
    for rec in pic_agg.values():
        cnt = int(rec.get("open_findings") or 0)
        rec["avg_aging"] = round((rec.get("_sum_aging") or 0) / cnt, 1) if cnt else 0.0
        rec.pop("_sum_aging", None)
        pics.append(rec)

    pics.sort(key=lambda item: (item.get("open_findings") or 0, item.get("avg_aging") or 0), reverse=True)
    findings.sort(key=lambda item: item.get("aging_days") or 0, reverse=True)

    return {
        "directorate": directorate,
        "open_findings": len(findings),
        "pics": pics,
        "findings": findings,
        "bucket": normalized_bucket,
    }


@router.get("/api/v1/analytics/directorate-performance")
def get_directorate_performance(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )
    sql = text(
        f"""
        SELECT directorate,
               COUNT(*) AS total_findings,
               SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS open_findings,
               SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END) AS closed_findings,
               AVG(aging_days) AS avg_aging,
               AVG(CASE WHEN status = 'Open' AND remaining_days IS NOT NULL THEN remaining_days END) AS avg_remaining,
             SUM(CASE WHEN status = 'Open' AND remaining_days IS NOT NULL AND remaining_days < 30 THEN 1 ELSE 0 END) AS open_lt_30,
             SUM(CASE WHEN status = 'Open' AND remaining_days IS NOT NULL AND remaining_days >= 30 AND remaining_days <= 60 THEN 1 ELSE 0 END) AS open_30_60,
             SUM(CASE WHEN status = 'Open' AND remaining_days IS NOT NULL AND remaining_days > 60 THEN 1 ELSE 0 END) AS open_gt_60,
               SUM(CASE WHEN status = 'Open' AND risk_level = 'High' THEN 1 ELSE 0 END) AS high_risk_open
        FROM audit_findings
        {where_sql}
        GROUP BY directorate
        ORDER BY total_findings DESC
        """
    )
    rows = db.execute(sql, params).mappings().all()
    return [
        {
            "directorate": row["directorate"],
            "total": int(row["total_findings"] or 0),
            "open": int(row["open_findings"] or 0),
            "closed": int(row["closed_findings"] or 0),
            "avg_aging": float(row["avg_aging"]) if row["avg_aging"] is not None else None,
            "avg_remaining": float(row["avg_remaining"]) if row["avg_remaining"] is not None else None,
            "open_lt_30": int(row["open_lt_30"] or 0),
            "open_30_60": int(row["open_30_60"] or 0),
            "open_gt_60": int(row["open_gt_60"] or 0),
            "high_risk_open": int(row["high_risk_open"] or 0),
        }
        for row in rows
    ]


@router.get("/api/v1/analytics/risk-deadline")
def get_risk_deadline_points(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )
    conjunction = " AND " if where_sql else " WHERE "
    sql = text(
        f"""
        SELECT finding_code, directorate, risk_level, status, finding_date, deadline_date, aging_days
        FROM audit_findings
        {where_sql}{conjunction}deadline_date IS NOT NULL
        """
    )
    rows = db.execute(sql, params).mappings().all()
    today = datetime.utcnow().date()
    points = []
    for row in rows:
        deadline = row.get("deadline_date")
        deadline_date = _parse_iso_date_safe(deadline)
        finding_date = _parse_iso_date_safe(row.get("finding_date"))
        if not deadline_date:
            continue
        days_remaining = (deadline_date - today).days if row.get("status") != "Closed" else 0
        points.append(
            {
                "finding_code": row["finding_code"],
                "directorate": row["directorate"],
                "risk_level": row["risk_level"],
                "status": row["status"],
                "finding_date": finding_date.isoformat() if finding_date else None,
                "deadline_date": deadline_date.isoformat(),
                "aging_days": int(row.get("aging_days") or 0),
                "days_remaining": days_remaining,
            }
        )
    return points


@router.get("/api/v1/analytics/pic-workload")
def get_pic_workload(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )
    conjunction = " AND " if where_sql else " WHERE "
    sql = text(
        f"""
        SELECT finding_code, directorate, risk_level, status, deadline_date, pic_details
        FROM audit_findings
        {where_sql}{conjunction}pic_details IS NOT NULL
        """
    )
    rows = db.execute(sql, params).mappings().all()
    aggregates: Dict[str, Dict[str, Any]] = {}

    for row in rows:
        details = _maybe_parse_json(row.get("pic_details")) or []
        if not isinstance(details, list):
            continue
        for detail in details:
            name = str(detail.get("name", "")).strip()
            if not name:
                continue
            status = detail.get("status") or "Open"
            deadline_raw = detail.get("deadline_date") or detail.get("deadline")
            deadline_date = _parse_iso_date_safe(deadline_raw)
            record = aggregates.setdefault(
                name,
                {
                    "pic": name,
                    "open": 0,
                    "closed": 0,
                    "total": 0,
                    "nearest_deadline": None,
                    "findings": [],
                },
            )
            record["total"] += 1
            if status == "Closed":
                record["closed"] += 1
            else:
                record["open"] += 1
            if deadline_date:
                current_deadline = record["nearest_deadline"]
                if current_deadline is None or deadline_date < current_deadline:
                    record["nearest_deadline"] = deadline_date
            record["findings"].append(
                {
                    "finding_code": row["finding_code"],
                    "risk_level": row["risk_level"],
                    "status": status,
                    "directorate": row["directorate"],
                    "deadline_date": deadline_date.isoformat() if deadline_date else None,
                }
            )

    result = []
    for record in aggregates.values():
        nearest = record["nearest_deadline"]
        record["nearest_deadline"] = nearest.isoformat() if isinstance(nearest, date) else None
        result.append(record)
    result.sort(key=lambda item: (item["open"], item["total"]), reverse=True)
    return result


@router.get("/api/v1/analytics/pic-details")
def get_pic_details(
    pic: str = Query(..., min_length=1),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    limit: int = Query(250, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    """Drill-down details for a specific PIC.

    NOTE: This matches /api/v1/analytics/pic-workload semantics:
    - Per-PIC status is derived from pic_details[].status (fallback 'Open')
    - Per-PIC deadline is derived from pic_details[].deadline_date or deadline
    """

    target = pic.strip()
    if not target:
        raise HTTPException(status_code=400, detail="pic is required")
    target_key = target.casefold()

    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )
    params["limit"] = limit

    conjunction = " AND " if where_sql else " WHERE "
    sql = text(
        f"""
        SELECT finding_code, directorate, issue_title, risk_level, status, deadline_date, pic_details
        FROM audit_findings
        {where_sql}{conjunction}pic_details IS NOT NULL
        """
    )
    rows = db.execute(sql, params).mappings().all()

    items: list[Dict[str, Any]] = []
    open_count = 0
    closed_count = 0
    total_count = 0
    nearest_deadline: Optional[date] = None

    for row in rows:
        details = _maybe_parse_json(row.get("pic_details")) or []
        if not isinstance(details, list):
            continue
        for detail in details:
            try:
                name = str(detail.get("name", "")).strip()
            except Exception:
                name = ""
            if not name or name.casefold() != target_key:
                continue

            status = detail.get("status") or "Open"
            deadline_raw = detail.get("deadline_date") or detail.get("deadline")
            deadline_date = _parse_iso_date_safe(deadline_raw)

            total_count += 1
            if status == "Closed":
                closed_count += 1
            else:
                open_count += 1

            if deadline_date:
                if nearest_deadline is None or deadline_date < nearest_deadline:
                    nearest_deadline = deadline_date

            items.append(
                {
                    "finding_code": row.get("finding_code"),
                    "directorate": row.get("directorate"),
                    "issue_title": row.get("issue_title"),
                    "risk_level": row.get("risk_level"),
                    "pic_status": status,
                    "finding_status": row.get("status"),
                    "deadline_date": deadline_date.isoformat() if deadline_date else None,
                }
            )

    def _deadline_sort_key(value: Optional[str]):
        parsed = _parse_iso_date_safe(value)
        return parsed or date.max

    items.sort(
        key=lambda item: (
            _deadline_sort_key(item.get("deadline_date")),
            0 if item.get("pic_status") != "Closed" else 1,
            str(item.get("finding_code") or ""),
        )
    )
    items = items[:limit]

    return {
        "pic": target,
        "open": open_count,
        "closed": closed_count,
        "total": total_count,
        "nearest_deadline": nearest_deadline.isoformat() if isinstance(nearest_deadline, date) else None,
        "items": items,
        "filters": {
            "start_date": start_date,
            "end_date": end_date,
            "status": status_filter,
            "directorate": directorate_filter,
        },
        "generated_at": datetime.utcnow().isoformat() + "Z",
    }


@router.get("/api/v1/analytics/trends")
def get_findings_trends(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    opened_where, opened_params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )

    # Closed series is based on updated_at (when a finding becomes Closed).
    closed_where, closed_params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="updated_at",
    )
    closed_conjunction = " AND " if closed_where else " WHERE "
    # Always ensure we only count closed events.
    closed_where_final = f"{closed_where}{closed_conjunction}status = 'Closed' AND updated_at IS NOT NULL"

    opened_sql = text(
        f"""
        SELECT DATE_FORMAT(finding_date, '%Y-%m-01') AS period, COUNT(*) AS opened
        FROM audit_findings
        {opened_where}
        GROUP BY period
        ORDER BY period
        """
    )
    closed_sql = text(
        f"""
        SELECT DATE_FORMAT(updated_at, '%Y-%m-01') AS period, COUNT(*) AS closed
        FROM audit_findings
        {closed_where_final}
        GROUP BY period
        ORDER BY period
        """
    )
    opened_rows = db.execute(opened_sql, opened_params).mappings().all()
    closed_rows = db.execute(closed_sql, closed_params).mappings().all()

    trend: Dict[str, Dict[str, Any]] = {}
    for row in opened_rows:
        period = row.get("period")
        if not period:
            continue
        bucket = trend.setdefault(period, {"period": period, "opened": 0, "closed": 0})
        bucket["opened"] = int(row.get("opened") or 0)

    for row in closed_rows:
        period = row.get("period")
        if not period:
            continue
        bucket = trend.setdefault(period, {"period": period, "opened": 0, "closed": 0})
        bucket["closed"] = int(row.get("closed") or 0)

    return [trend[key] for key in sorted(trend.keys())]


@router.get("/api/v1/analytics/root-causes")
def get_root_cause_breakdown(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,
    directorate_filter: Optional[str] = None,
    db: Session = Depends(get_db),
):
    where_sql, params = _build_findings_filters_where(
        start_date=start_date,
        end_date=end_date,
        status_filter=status_filter,
        directorate_filter=directorate_filter,
        date_column="finding_date",
    )

    def _aggregate(query: str, label_key: str) -> list[Dict[str, Any]]:
        rows = db.execute(text(query), params).mappings().all()
        return [
            {
                label_key: row["bucket"],
                "total": int(row["total"] or 0),
            }
            for row in rows
        ]

    by_origin = _aggregate(
        f"""
        SELECT COALESCE(NULLIF(TRIM(origin), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
        {where_sql}
        GROUP BY bucket
        ORDER BY total DESC
        """,
        "origin",
    )

    by_issue_category = _aggregate(
        f"""
        SELECT COALESCE(NULLIF(TRIM(issue_category), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
        {where_sql}
        GROUP BY bucket
        ORDER BY total DESC
        """,
        "issue_category",
    )

    by_recommendation_category = _aggregate(
        f"""
        SELECT COALESCE(NULLIF(TRIM(recommendation_category), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
        {where_sql}
        GROUP BY bucket
        ORDER BY total DESC
        """,
        "recommendation_category",
    )

    return {
        "by_origin": by_origin,
        "by_issue_category": by_issue_category,
        "by_recommendation_category": by_recommendation_category,
    }


@router.patch("/api/v1/findings/{finding_code}", response_model=AuditFindingItem)
def update_finding(
    finding_code: str,
    payload: AuditFindingUpdate,
    db: Session = Depends(get_db),
):
    finding = (
        db.execute(select(AuditFinding).where(AuditFinding.finding_code == finding_code))
        .scalars()
        .first()
    )
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")

    update_data = payload.dict(exclude_unset=True)
    performed_by = update_data.pop("performed_by", None) or "unknown"

    if not update_data:
        raise HTTPException(status_code=400, detail="No updates supplied")

    processed_update: Dict[str, Any] = {}
    for field, value in update_data.items():
        if field == "deadline_date":
            parsed: Optional[date]
            if value in (None, ""):
                parsed = None
            elif isinstance(value, date):
                parsed = value
            elif isinstance(value, datetime):
                parsed = value.date()
            elif isinstance(value, str):
                parsed = _parse_iso_date_safe(value)
                if parsed is None and value.strip():
                    raise HTTPException(status_code=400, detail="Invalid deadline_date format")
            else:
                raise HTTPException(status_code=400, detail="Unsupported deadline_date value")
            processed_update[field] = parsed
            continue

        if isinstance(value, str):
            cleaned = value.strip()
            if field in {"issue_title", "directorate"}:
                if not cleaned:
                    raise HTTPException(status_code=400, detail=f"{field.replace('_', ' ').title()} cannot be empty")
                processed_update[field] = cleaned
                continue
            if field == "risk_level":
                normalized = cleaned.title()
                if normalized not in {"Low", "Medium", "High"}:
                    raise HTTPException(status_code=400, detail="Invalid risk level")
                processed_update[field] = normalized
                continue
            if field == "status":
                normalized = cleaned.title()
                if normalized not in {"Open", "Closed"}:
                    raise HTTPException(status_code=400, detail="Invalid status")
                processed_update[field] = normalized
                continue
            processed_update[field] = cleaned if cleaned else None
            continue

        processed_update[field] = value

    changes: Dict[str, Dict[str, Any]] = {}

    for field, value in processed_update.items():
        if not hasattr(finding, field):
            continue
        current_value = getattr(finding, field)
        if value == current_value:
            continue
        setattr(finding, field, value)
        changes[field] = {
            "old": _serialize_value(current_value),
            "new": _serialize_value(value),
        }

    if not changes:
        raise HTTPException(status_code=400, detail="No changes detected")

    previous_remaining = getattr(finding, "remaining_days", None)
    cutoff_for_update = _determine_quarter_cutoff(datetime.utcnow().date())
    if finding.deadline_date:
        new_remaining = (finding.deadline_date - cutoff_for_update).days
    else:
        new_remaining = None
    finding.remaining_days = new_remaining
    if previous_remaining != new_remaining:
        changes["remaining_days"] = {
            "old": previous_remaining,
            "new": new_remaining,
        }

    audit_entry = AuditFindingLog(
        finding_code=finding.finding_code,
        action="update_finding",
        details=changes,
        performed_by=performed_by,
    )
    db.add(audit_entry)

    notification: Optional[Notification] = None
    if "status" in changes:
        new_status = getattr(finding, "status")
        level = "success" if new_status == "Closed" else "info"
        notification = Notification(
            title="Finding Status Updated",
            message=f"Finding {finding.finding_code} status set to {new_status}",
            level=level,
            is_read=False,
        )
    elif "deadline_date" in changes:
        deadline_val = getattr(finding, "deadline_date")
        deadline_text = deadline_val.isoformat() if deadline_val else "None"
        notification = Notification(
            title="Finding Deadline Updated",
            message=f"Finding {finding.finding_code} deadline changed to {deadline_text}",
            level="info",
            is_read=False,
        )

    if notification:
        db.add(notification)

    db.commit()
    db.refresh(finding)

    return AuditFindingItem(
        finding_code=finding.finding_code,
        directorate=finding.directorate,
        issue_title=finding.issue_title,
        description=finding.description,
        pic_name=finding.pic_name,
        pic_details=finding.pic_details,
        origin=finding.origin,
        recommendation_category=finding.recommendation_category,
        issue_category=finding.issue_category,
        assignment_period=finding.assignment_period,
        assignment_name=finding.assignment_name,
        company=finding.company,
        function=finding.function,
        risk_level=finding.risk_level,
        status=finding.status,
        finding_date=finding.finding_date,
        deadline_date=finding.deadline_date,
        remaining_days=finding.remaining_days,
        aging_days=finding.aging_days,
    )


def _fetch_distinct_nonempty(db: Session, column: str) -> list[str]:
    sql = text(
        f"""
        SELECT DISTINCT {column} AS val
        FROM audit_findings
        WHERE {column} IS NOT NULL AND TRIM({column}) <> ''
        ORDER BY {column} ASC
        """
    )
    rows = db.execute(sql).scalars().all()
    return [str(v) for v in rows]


@router.get("/api/v1/findings/filter-options", response_model=FindingsFilterOptions)
def get_filter_options(db: Session = Depends(get_db)):
    directorates = _fetch_distinct_nonempty(db, "directorate")
    statuses = _fetch_distinct_nonempty(db, "status")
    risk_levels = _fetch_distinct_nonempty(db, "risk_level")
    origins = _fetch_distinct_nonempty(db, "origin")
    companies = _fetch_distinct_nonempty(db, "company")
    assignment_names = _fetch_distinct_nonempty(db, "assignment_name")
    assignment_periods = _fetch_distinct_nonempty(db, "assignment_period")
    functions = _fetch_distinct_nonempty(db, "`function`")
    pics = _fetch_distinct_nonempty(db, "pic_name")

    return FindingsFilterOptions(
        directorates=directorates,
        statuses=statuses,
        risk_levels=risk_levels,
        origins=origins,
        companies=companies,
        assignment_names=assignment_names,
        assignment_periods=assignment_periods,
        functions=functions,
        pics=pics,
    )


@router.get("/api/v1/findings/{finding_code}/logs", response_model=list[AuditFindingLogItem])
def list_finding_logs(finding_code: str, db: Session = Depends(get_db)):
    logs = (
        db.execute(
            select(AuditFindingLog)
            .where(AuditFindingLog.finding_code == finding_code)
            .order_by(AuditFindingLog.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [
        AuditFindingLogItem(
            id=log.id,
            finding_code=log.finding_code,
            action=log.action,
            details=log.details,
            performed_by=log.performed_by,
            created_at=log.created_at,
        )
        for log in logs
    ]


@router.get("/api/v1/notifications", response_model=list[NotificationItem])
def list_notifications(db: Session = Depends(get_db)):
    notifications = db.execute(select(Notification).order_by(Notification.created_at.desc())).scalars().all()
    return [
        NotificationItem(
            id=note.id,
            title=note.title,
            message=note.message,
            level=note.level,
            is_read=note.is_read,
            created_at=note.created_at,
        )
        for note in notifications
    ]


@router.post("/api/v1/notifications/{notification_id}/read", response_model=NotificationItem)
def mark_notification_read(notification_id: int, db: Session = Depends(get_db)):
    notification = (
        db.execute(select(Notification).where(Notification.id == notification_id))
        .scalars()
        .first()
    )
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    if not notification.is_read:
        notification.is_read = True
        db.commit()
        db.refresh(notification)

    return NotificationItem(
        id=notification.id,
        title=notification.title,
        message=notification.message,
        level=notification.level,
        is_read=notification.is_read,
        created_at=notification.created_at,
    )
