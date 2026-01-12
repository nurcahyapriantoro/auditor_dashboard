from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.database import Base, engine
from app.db.setup import ensure_deadline_date_column, ensure_status_enum_values


def create_app() -> FastAPI:
    """Configure and return the FastAPI application instance."""

    app = FastAPI(title="Audit Command Center (ACC) API", version="0.1.0")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(router)
    return app


# Ensure tables and compatibility tweaks exist before the app serves requests.
Base.metadata.create_all(bind=engine)
ensure_deadline_date_column()
ensure_status_enum_values()

app = create_app()
import io
import json
import re
from typing import Optional, Dict, Any

import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, func, text
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.orm import Session

from app.database import engine, Base, get_db
from app.models import AuditFinding, AuditFindingLog, Notification
from app.schemas import (
    DashboardStats,
    FindingsListResponse,
    AuditFindingBase,
    AuditFindingItem,
    AuditFindingUpdate,
    AuditFindingLogItem,
    NotificationItem,
    FindingsFilterOptions,
)
import os
from datetime import datetime, date
try:
    import redis  # optional caching
except Exception:
    redis = None

app = FastAPI(title="Audit Command Center (ACC) API", version="0.1.0")

IDEAGEN_SHEET_NAME = "Ideagen Internal Audit export d"
DIRECTORATE_KEYWORDS: dict[str, list[str]] = {
    "Top Management": ["Direktur Utama"],
    "Direktorat Manajemen Risiko": [
        "Direktur Manajemen Risiko",
        "VP Operational & Project Risk Management",
        "VP Risk Strategy & Governance",
    ],
    "Direktorat Perencanaan Bisnis": [
        "Direktur Perencanaan Bisnis",
        "VP Strategic Planning & Investment Management",
        "VP Business Development",
        "VP Sustainability",
    ],
    "Direktorat Tanker Minyak Mentah & Minyak Bumi": [
        "Direktur Tanker Minyak Mentah & Minyak Bumi",
        "VP Crude & Dirty Petroleum Tanker",
        "VP Clean Petroleum Tanker",
        "VP Tanker Opt., Performance & Solution",
        "Manager Claim & Post Fixture",
        "Manager Bunker, Agency & Performance",
    ],
    "Direktorat Gas, Petrokimia & Bisnis Baru": [
        "Direktur Gas, Petrokimia & Bisnis Baru",
        "VP Gas",
        "VP Petrochemical & New Business",
        "VP Marine & Terminal Services",
        "Manager Optimization, Performance & Solution",
    ],
    "Direktorat Armada": [
        "Direktur Armada",
        "VP Technical Fleet Management",
        "Manager Fleet Technical Performance",
        "Manager Fleet Financial Performance",
        "VP Fleet Performance & Crewing Management",
        "Manager Tanker & Offshore Project",
        "Manager LPSQ",
        "VP Fleet",
    ],
    "Direktorat Keuangan": [
        "Direktur Keuangan",
        "VP Controller",
        "VP Financing, Tax, & Treasury",
        "VP Policy & Risk Management",
        "Manager Policy Development & Assurance",
    ],
    "Direktorat SDM & Penunjang Bisnis (Human Capital & Business Support)": [
        "Direktur SDM & Penunjang Bisnis",
        "VP Human Capital",
        "Manager HC Operation",
        "Manager HC Business Partner",
        "Manager HC Strategic",
        "Manager Organization & Culture Management",
        "VP Procurement & Asset Management",
        "Manager Procurement",
        "Manager Asset Management",
        "VP ICT",
        "Manager ICT Business Solution",
    ],
    "Fungsi Korporat & Pendukung Lainnya": [
        "Corporate Secretary",
        "VP HSSE",
        "Manager Shipping Safety Assurance & Crisis Management Planning",
        "VP Legal Counsel",
        "VP Digitalization & Buss. Transformation",
        "Managing Director PIS APAC",
    ],
    "Entitas Anak Perusahaan": [
        "PT Pertamina Energy Terminal",
        "PT Pertamina Port & Logistics",
        "PT Pertamina Marine Solution",
    ],
}

_DIRECTORATE_KEYWORDS_LOWER: dict[str, list[str]] = {
    group: [keyword.lower() for keyword in keywords]
    for group, keywords in DIRECTORATE_KEYWORDS.items()
}


def _infer_directorate_from_pic(pic_value: Optional[str], existing_directorate: Optional[str]) -> str:
    def _to_clean_string(value: Optional[str]) -> str:
        if value is None:
            return ""
        try:
            if pd.isna(value):
                return ""
        except TypeError:
            pass
        text = str(value).strip()
        return text

    pic_text = _to_clean_string(pic_value)
    existing_text = _to_clean_string(existing_directorate)

    if pic_text:
        lowered_pic = pic_text.lower()
        for group, keywords in _DIRECTORATE_KEYWORDS_LOWER.items():
            for keyword in keywords:
                if keyword and keyword in lowered_pic:
                    return group
    if existing_text:
        return existing_text
    return "Uncategorized"

# Enable CORS (adjust origins as needed)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ensure tables exist (optional; for dev convenience)
Base.metadata.create_all(bind=engine)


def _ensure_deadline_date_column():
    try:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE audit_findings CHANGE COLUMN deadline deadline_date DATE NULL"))
    except Exception:
        pass

    try:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE audit_findings ADD COLUMN IF NOT EXISTS deadline_date DATE NULL AFTER finding_date"))
    except Exception:
        pass


_ensure_deadline_date_column()


def _ensure_status_enum_values():
    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    """
                    ALTER TABLE audit_findings
                    MODIFY COLUMN status ENUM('Open','Closed') NOT NULL DEFAULT 'Open'
                    """
                )
            )
    except Exception:
        pass


_ensure_status_enum_values()


PIC_CODE_PREFIX = re.compile(r"^(?:[A-Z]{1,6}(?:\.\d{1,6})+|[A-Z]{1,6}\d{2,6})(?:\s*[-\u2013\u2014:]*)", re.ASCII)


def _strip_pic_code(value: Any, allow_split: bool = False) -> str:
    if value is None:
        return ""
    try:
        if pd.isna(value):
            return ""
    except TypeError:
        pass
    text = str(value).strip()
    if not text:
        return ""
    if allow_split and any(sep in text for sep in (",", ";", "\n")):
        parts = re.split(r"[,;\n]+", text)
        cleaned_parts = [
            _strip_pic_code(part, allow_split=False)
            for part in parts
            if part and part.strip()
        ]
        cleaned_parts = [part for part in cleaned_parts if part]
        return ", ".join(cleaned_parts)
    cleaned = PIC_CODE_PREFIX.sub("", text, count=1)
    cleaned = cleaned.lstrip(" -:\u2013\u2014").strip()
    return cleaned


@app.get("/health")
def health():
    return {"status": "ok"}


def _maybe_parse_json(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (list, dict)):
        return value
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return None
        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            return stripped
    return value


def _parse_iso_date_safe(value: Any) -> Optional[date]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        try:
            return datetime.fromisoformat(value.replace("Z", "")).date()
        except ValueError:
            return None
    return None


def _determine_quarter_cutoff(reference_date: date) -> date:
    month = reference_date.month
    year = reference_date.year
    if month <= 3:
        return date(year - 1, 12, 31)
    if month <= 6:
        return date(year, 3, 31)
    if month <= 9:
        return date(year, 6, 30)
    return date(year, 9, 30)


def _clean_and_normalize_df(df: pd.DataFrame) -> pd.DataFrame:
    # If the incoming DataFrame lacks headers (because header=None), locate header row dynamically
    if pd.api.types.is_integer_dtype(df.columns):
        header_row_idx = None
        canonical_headers = {
            "Unique Reference",
            "Finding Code",
            "Directorate",
            "Title",
            "Issue Title",
            "Status",
            "Created Date",
            "Finding Date",
            "Revised End Date",
            "End Date",
            "PIC Auditee 1",
            "PIC Auditee 2",
            "PIC Auditee 3",
            "PIC Auditee 4",
        }
        scan_limit = min(15, len(df))
        for idx in range(scan_limit):
            row_values = df.iloc[idx].astype(str).str.strip().str.replace("\n", " ")
            matches = sum(val in canonical_headers for val in row_values)
            if matches >= 3:
                header_row_idx = idx
                break
        if header_row_idx is None:
            raise ValueError("Unable to detect header row in uploaded Excel sheet. Please ensure standard column names are present.")
        header_values = df.iloc[header_row_idx].astype(str).str.strip()
        df = df.iloc[header_row_idx + 1 :].reset_index(drop=True)
        df.columns = header_values
        df = df.dropna(how="all")
        df = df.loc[:, ~df.columns.duplicated()]

    # Standardize column names to snake_case expected by DB
    rename_map = {
        "Finding Code": "finding_code",
        "Unique Reference": "finding_code",
        "Directorate": "directorate",
        "PIC Name": "pic_name",
        "Issue Title": "issue_title",
        "Title": "issue_title",
        "Description": "description",
        "Origin": "origin",
        "Type": "recommendation_type",
        "Recommendation Category": "recommendation_category",
        "Issue Category": "issue_category",
        "Assignment Period": "assignment_period",
        "Assignment Name": "assignment_name",
        "Assignment Reference": "assignment_reference",
        "Company": "company",
        "Function": "function",
        "Auditable Areas": "auditable_areas",
        "Risk Level": "risk_level",
        "Status": "status",
        "Finding Date": "finding_date",
        "Created Date": "finding_date",
        "Start Date": "start_date",
        "Implementation Date": "implementation_date",
        "Deadline": "deadline_date",
        "Revised End Date": "revised_end_date",
        "End Date": "end_date",
    }

    for idx in range(1, 5):
        rename_map[f"PIC Auditee {idx}"] = f"pic_auditee_{idx}"
        rename_map[f"End Date PIC {idx}"] = f"end_date_pic_{idx}"
        rename_map[f"Status Progress PIC {idx}"] = f"status_progress_pic_{idx}"
        rename_map[f"Closed Date PIC {idx}"] = f"closed_date_pic_{idx}"
        for sub in range(1, 4):
            rename_map[f"Revised End Date {idx}.{sub}"] = f"revised_end_date_pic_{idx}_{sub}"

    df = df.rename(columns=rename_map).copy()
    df.columns = [str(col).strip() for col in df.columns]

    # Ensure text fields gracefully handle NaN
    text_fields = [
        "issue_title",
        "description",
        "pic_name",
        "origin",
        "recommendation_category",
        "issue_category",
        "assignment_period",
        "assignment_name",
        "company",
        "function",
    ]
    for col in text_fields:
        if col in df.columns:
            df[col] = df[col].fillna("").apply(lambda v: str(v).strip())

    allowed_status = {"Open", "Closed"}

    def clean_status(status_raw: Optional[str]) -> str:
        if status_raw is None or (isinstance(status_raw, float) and pd.isna(status_raw)):
            return "Open"
        status_str = str(status_raw).lower()
        if "closed" in status_str or "verified" in status_str:
            return "Closed"
        return "Open"

    if "status" in df.columns:
        df["status"] = df["status"].apply(clean_status)
    else:
        df["status"] = "Open"

    def norm_enum(val: Optional[str], allowed: set[str]) -> str:
        if val is None:
            raise ValueError("ENUM column contains null")
        s = str(val).strip().title()
        if s not in allowed:
            raise ValueError(f"Invalid enum value: {s}")
        return s

    df["status"] = df["status"].apply(lambda v: norm_enum(v, allowed_status))

    # Merge PIC columns into a single display string
    pic_name_cols = [f"pic_auditee_{idx}" for idx in range(1, 5) if f"pic_auditee_{idx}" in df.columns]
    if pic_name_cols:
        for col in pic_name_cols:
            df[col] = df[col].apply(_strip_pic_code).replace({"": pd.NA})

        def _merge_pic_row(row: pd.Series) -> str:
            cleaned_names: list[str] = []
            for val in row:
                cleaned = _strip_pic_code(val)
                if cleaned:
                    cleaned_names.append(cleaned)
            return ", ".join(cleaned_names)

        merged_pic_series = df[pic_name_cols].apply(_merge_pic_row, axis=1)
        merged_pic_series = merged_pic_series.replace({"": pd.NA})
        if "pic_name" in df.columns and not df["pic_name"].empty:
            existing_pic = df["pic_name"]
            keep_mask = existing_pic.notna() & (existing_pic.astype(str).str.strip() != "")
            df["pic_name"] = existing_pic.where(keep_mask, merged_pic_series)
        else:
            df["pic_name"] = merged_pic_series
    elif "pic_name" in df.columns:
        df["pic_name"] = df["pic_name"].apply(lambda v: _strip_pic_code(v, allow_split=True)).replace({"": pd.NA})
    else:
        df["pic_name"] = pd.NA

    if "pic_name" in df.columns:
        df["pic_name"] = df["pic_name"].apply(
            lambda v: pd.NA if pd.isna(v) else _strip_pic_code(v, allow_split=True)
        ).replace({"": pd.NA})

    df["directorate"] = df.apply(
        lambda row: _infer_directorate_from_pic(row.get("pic_name"), row.get("directorate")),
        axis=1,
    )

    # Convert date strings (day-first) to date objects
    def _parse_excel_date(series: pd.Series, column_name: str) -> pd.Series:
        parsed = pd.to_datetime(series, errors="coerce", dayfirst=True).dt.date
        invalid_mask = parsed.isna() & series.notna() & (series.astype(str).str.strip() != "")
        if invalid_mask.any():
            raise ValueError(f"Invalid dates found in {column_name}")
        return parsed

    date_columns = {
        "finding_date",
        "deadline_date",
        "revised_end_date",
        "end_date",
        "start_date",
        "implementation_date",
    }
    for idx in range(1, 5):
        date_columns.add(f"end_date_pic_{idx}")
        date_columns.add(f"closed_date_pic_{idx}")
        for sub in range(1, 4):
            date_columns.add(f"revised_end_date_pic_{idx}_{sub}")

    for column_name in date_columns:
        if column_name in df.columns:
            df[column_name] = _parse_excel_date(df[column_name], column_name)

    if "finding_date" not in df.columns:
        raise ValueError("Missing required column: finding_date")
    if df["finding_date"].isna().any():
        raise ValueError("Invalid dates found in finding_date")

    today = datetime.utcnow().date()
    cutoff_date = _determine_quarter_cutoff(today)

    def _calc_aging(val: Any) -> int:
        if val in (None, ""):
            return 0
        if isinstance(val, float) and pd.isna(val):
            return 0
        if isinstance(val, pd.Timestamp):
            current_date = val.date()
        else:
            current_date = val
        if current_date is None:
            return 0
        delta = today - current_date
        return max(delta.days, 0)

    df["aging_days"] = df["finding_date"].apply(_calc_aging)

    def _derive_risk(days: int) -> str:
        if days < 30:
            return "Low"
        if days <= 90:
            return "Medium"
        return "High"

    df["risk_level"] = df["aging_days"].apply(_derive_risk)
    allowed_risk = {"Low", "Medium", "High"}
    df["risk_level"] = df["risk_level"].apply(lambda v: norm_enum(v, allowed_risk))

    # Build PIC details and aggregate deadlines
    pic_detail_records: list[list[Dict[str, Any]]] = []
    pic_deadline_candidates: list[list[date]] = []

    def _valid_date(value: Any) -> Optional[date]:
        if value is None:
            return None
        if isinstance(value, float) and pd.isna(value):
            return None
        if isinstance(value, pd.Timestamp):
            return value.date()
        try:
            if pd.isna(value):
                return None
        except TypeError:
            pass
        return value

    for _, row in df.iterrows():
        details: list[Dict[str, Any]] = []
        deadlines: list[date] = []
        for idx in range(1, 5):
            name_key = f"pic_auditee_{idx}"
            if name_key not in row.index:
                continue
            raw_name = row.get(name_key)
            name = _strip_pic_code(raw_name)
            if not name:
                continue
            status_raw = row.get(f"status_progress_pic_{idx}")
            status_clean = clean_status(status_raw)
            candidate_dates: list[date] = []
            for sub in range(1, 4):
                date_val = _valid_date(row.get(f"revised_end_date_pic_{idx}_{sub}"))
                if date_val:
                    candidate_dates.append(date_val)
            for col_name in [f"end_date_pic_{idx}", f"closed_date_pic_{idx}"]:
                date_val = _valid_date(row.get(col_name))
                if date_val:
                    candidate_dates.append(date_val)
            pic_deadline = max(candidate_dates) if candidate_dates else None
            if pic_deadline:
                deadlines.append(pic_deadline)
            details.append({
                "name": name,
                "status": status_clean,
                "deadline": pic_deadline,
            })
        pic_detail_records.append(details)
        pic_deadline_candidates.append(deadlines)

    aggregated_deadlines = []
    aggregated_status = []
    serialized_details = []
    adjusted_aging = []
    aggregated_remaining_days = []

    for idx, row in df.iterrows():
        details = pic_detail_records[idx]
        deadlines = pic_deadline_candidates[idx]
        baseline_candidates = []
        for key in ("deadline_date", "revised_end_date", "end_date"):
            if key in row.index:
                val = _valid_date(row.get(key))
                if val:
                    baseline_candidates.append(val)
        baseline_candidates.extend(deadlines)
        # Use the latest available date from all deadline-related columns
        chosen_deadline = max(baseline_candidates) if baseline_candidates else None
        aggregated_deadlines.append(chosen_deadline)
        if chosen_deadline:
            remaining_delta = (chosen_deadline - cutoff_date).days
            aggregated_remaining_days.append(int(remaining_delta))
        else:
            aggregated_remaining_days.append(pd.NA)

        all_closed = bool(details) and all(detail["status"] == "Closed" for detail in details)
        current_status = row.get("status")
        if all_closed:
            current_status = "Closed"
        aggregated_status.append(current_status)

        serialized = [
            {
                "name": detail["name"],
                "status": detail["status"],
                "deadline_date": detail["deadline"].isoformat() if detail["deadline"] else None,
            }
            for detail in details
        ]
        serialized_details.append(serialized if serialized else None)

        aging_value = row.get("aging_days")
        if current_status == "Closed":
            adjusted_aging.append(0)
        else:
            adjusted_aging.append(int(aging_value) if aging_value is not None and not pd.isna(aging_value) else 0)

    df["deadline_date"] = aggregated_deadlines
    df["status"] = aggregated_status
    df["pic_details"] = serialized_details
    df["aging_days"] = adjusted_aging
    df["remaining_days"] = aggregated_remaining_days

    # Ensure required columns present
    required = ["finding_code", "directorate", "issue_title", "risk_level", "status", "finding_date"]
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(
            "Missing required columns. Expected: finding_code, directorate, issue_title, risk_level, status, finding_date"
        )

    final_cols = [
        "finding_code",
        "directorate",
        "pic_name",
        "pic_details",
        "issue_title",
        "description",
        "origin",
        "recommendation_category",
        "issue_category",
        "assignment_period",
        "assignment_name",
        "company",
        "function",
        "risk_level",
        "status",
        "finding_date",
        "deadline_date",
        "remaining_days",
        "aging_days",
    ]

    for col in final_cols:
        if col not in df.columns:
            df[col] = pd.NA

    return df[final_cols]


@app.post("/api/v1/upload")
async def upload_audit_data(file: UploadFile = File(...), db: Session = Depends(get_db)):
    filename = file.filename or ""
    if not (filename.endswith(".xlsx") or filename.endswith(".csv")):
        raise HTTPException(status_code=400, detail="File must be .xlsx or .csv")

    try:
        content = await file.read()
        buffer = io.BytesIO(content)
        if filename.endswith(".xlsx"):
            try:
                df = pd.read_excel(buffer, sheet_name=IDEAGEN_SHEET_NAME, engine="openpyxl", header=None)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Excel file must contain sheet '{IDEAGEN_SHEET_NAME}'") from exc
        else:
            df = pd.read_csv(buffer)

        df = _clean_and_normalize_df(df)

        # Prepare bulk rows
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

        # Single bulk upsert statement
        stmt = mysql_insert(AuditFinding)
        upsert_stmt = stmt.on_duplicate_key_update(
            directorate=stmt.inserted.directorate,
            pic_name=stmt.inserted.pic_name,
            pic_details=stmt.inserted.pic_details,
            issue_title=stmt.inserted.issue_title,
            description=stmt.inserted.description,
            origin=stmt.inserted.origin,
            recommendation_category=stmt.inserted.recommendation_category,
            issue_category=stmt.inserted.issue_category,
            assignment_period=stmt.inserted.assignment_period,
            assignment_name=stmt.inserted.assignment_name,
            company=stmt.inserted.company,
            function=stmt.inserted.function,
            risk_level=stmt.inserted.risk_level,
            status=stmt.inserted.status,
            finding_date=stmt.inserted.finding_date,
            deadline_date=stmt.inserted.deadline_date,
            aging_days=stmt.inserted.aging_days,
            remaining_days=stmt.inserted.remaining_days,
        )
        db.execute(upsert_stmt, rows)
        db.commit()
        return {"status": "success", "rows_processed": len(rows)}
    except ValueError as ve:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Upload failed: {e}")


@app.get("/api/v1/stats", response_model=DashboardStats)
def get_dashboard_stats(db: Session = Depends(get_db)):
    total = db.execute(select(func.count()).select_from(AuditFinding)).scalar_one()

    closed = db.execute(select(func.count()).where(AuditFinding.status == text("'Closed'"))).scalar_one()

    completion_rate = float(closed) / float(total) * 100 if total else 0.0

    # Critical overdue: risk_level='High' and DATEDIFF(NOW(), finding_date) > 60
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

    last_updated = db.execute(
        text("SELECT MAX(updated_at) FROM audit_findings")
    ).scalar_one()

    return DashboardStats(
        total_findings=total,
        completion_rate=round(completion_rate, 2),
        critical_overdue=critical_overdue,
        high_risk_open=high_risk_open,
        last_updated_at=last_updated,
    )


@app.get("/api/v1/findings", response_model=FindingsListResponse)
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


def _get_redis_client():
    url = os.getenv("REDIS_URL")
    if not url or not redis:
        return None
    try:
        return redis.Redis.from_url(url)
    except Exception:
        return None


@app.get("/api/v1/metrics")
def get_metrics(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status_filter: Optional[str] = None,  # 'Open' | 'Closed'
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
              SUM(
                CASE
                  WHEN status = 'Open'
                   AND deadline_date IS NOT NULL
                   AND deadline_date <= q.quarter_end
                   AND DATEDIFF(deadline_date, CURDATE()) < 30
                  THEN 1 ELSE 0
                END
              ) AS lt_30,
              SUM(
                CASE
                  WHEN status = 'Open'
                   AND deadline_date IS NOT NULL
                   AND deadline_date <= q.quarter_end
                   AND DATEDIFF(deadline_date, CURDATE()) >= 30
                   AND DATEDIFF(deadline_date, CURDATE()) <= 60
                  THEN 1 ELSE 0
                END
              ) AS bt_30_60,
              SUM(
                CASE
                  WHEN status = 'Open'
                   AND deadline_date IS NOT NULL
                   AND (
                     deadline_date > q.quarter_end
                     OR DATEDIFF(deadline_date, CURDATE()) > 60
                   )
                  THEN 1 ELSE 0
                END
              ) AS gt_60
            FROM audit_findings
            CROSS JOIN (
              SELECT CASE QUARTER(CURDATE())
                WHEN 1 THEN STR_TO_DATE(CONCAT(YEAR(CURDATE()), '-03-31'), '%Y-%m-%d')
                WHEN 2 THEN STR_TO_DATE(CONCAT(YEAR(CURDATE()), '-06-30'), '%Y-%m-%d')
                WHEN 3 THEN STR_TO_DATE(CONCAT(YEAR(CURDATE()), '-09-30'), '%Y-%m-%d')
                ELSE STR_TO_DATE(CONCAT(YEAR(CURDATE()), '-12-31'), '%Y-%m-%d')
              END AS quarter_end
            ) q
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
                client.setex(cache_key, 60, json.dumps(result))  # cache for 60 seconds
            except Exception:
                pass

        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"metrics_failed: {type(exc).__name__}: {exc}")


def _serialize_value(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


@app.get("/api/v1/analytics/directorate-performance")
def get_directorate_performance(db: Session = Depends(get_db)):
    sql = text(
        """
        SELECT directorate,
               COUNT(*) AS total_findings,
               SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS open_findings,
               SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END) AS closed_findings,
               AVG(aging_days) AS avg_aging,
               SUM(CASE WHEN status = 'Open' AND risk_level = 'High' THEN 1 ELSE 0 END) AS high_risk_open
        FROM audit_findings
        GROUP BY directorate
        ORDER BY total_findings DESC
        """
    )
    rows = db.execute(sql).mappings().all()
    return [
        {
            "directorate": row["directorate"],
            "total": int(row["total_findings"] or 0),
            "open": int(row["open_findings"] or 0),
            "closed": int(row["closed_findings"] or 0),
            "avg_aging": float(row["avg_aging"]) if row["avg_aging"] is not None else None,
            "high_risk_open": int(row["high_risk_open"] or 0),
        }
        for row in rows
    ]


@app.get("/api/v1/analytics/risk-deadline")
def get_risk_deadline_points(db: Session = Depends(get_db)):
    sql = text(
        """
        SELECT finding_code, directorate, risk_level, status, finding_date, deadline_date, aging_days
        FROM audit_findings
        WHERE deadline_date IS NOT NULL
        """
    )
    rows = db.execute(sql).mappings().all()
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


@app.get("/api/v1/analytics/pic-workload")
def get_pic_workload(db: Session = Depends(get_db)):
    sql = text(
        """
        SELECT finding_code, directorate, risk_level, status, deadline_date, pic_details
        FROM audit_findings
        WHERE pic_details IS NOT NULL
        """
    )
    rows = db.execute(sql).mappings().all()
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


@app.get("/api/v1/analytics/trends")
def get_findings_trends(db: Session = Depends(get_db)):
    opened_sql = text(
        """
        SELECT DATE_FORMAT(finding_date, '%Y-%m-01') AS period, COUNT(*) AS opened
        FROM audit_findings
        GROUP BY period
        ORDER BY period
        """
    )
    closed_sql = text(
        """
        SELECT DATE_FORMAT(updated_at, '%Y-%m-01') AS period, COUNT(*) AS closed
        FROM audit_findings
        WHERE status = 'Closed' AND updated_at IS NOT NULL
        GROUP BY period
        ORDER BY period
        """
    )
    opened_rows = db.execute(opened_sql).mappings().all()
    closed_rows = db.execute(closed_sql).mappings().all()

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


@app.get("/api/v1/analytics/root-causes")
def get_root_cause_breakdown(db: Session = Depends(get_db)):
    def _aggregate(query: str, label_key: str) -> list[Dict[str, Any]]:
        rows = db.execute(text(query)).mappings().all()
        return [
            {
                label_key: row["bucket"],
                "total": int(row["total"] or 0),
            }
            for row in rows
        ]

    by_origin = _aggregate(
        """
        SELECT COALESCE(NULLIF(TRIM(origin), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
        GROUP BY bucket
        ORDER BY total DESC
        """,
        "origin",
    )

    by_issue_category = _aggregate(
        """
        SELECT COALESCE(NULLIF(TRIM(issue_category), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
        GROUP BY bucket
        ORDER BY total DESC
        """,
        "issue_category",
    )

    by_recommendation_category = _aggregate(
        """
        SELECT COALESCE(NULLIF(TRIM(recommendation_category), ''), 'Unspecified') AS bucket, COUNT(*) AS total
        FROM audit_findings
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


@app.patch("/api/v1/findings/{finding_code}", response_model=AuditFindingItem)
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

    # Recalculate remaining days whenever data changes (deadline or quarter rules)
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


@app.get("/api/v1/findings/filter-options", response_model=FindingsFilterOptions)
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


@app.get("/api/v1/findings/{finding_code}/logs", response_model=list[AuditFindingLogItem])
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


@app.get("/api/v1/notifications", response_model=list[NotificationItem])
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


@app.post("/api/v1/notifications/{notification_id}/read", response_model=NotificationItem)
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
