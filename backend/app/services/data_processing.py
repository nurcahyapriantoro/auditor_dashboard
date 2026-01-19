import re
from datetime import datetime, date
from typing import Any, Dict, Optional

import pandas as pd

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
    "Entitas Anak Perusahaan": [
        "Fungsi Korporat & Pendukung Lainnya",
        "Corporate Secretary",
        "VP HSSE",
        "Manager Shipping Safety Assurance & Crisis Management Planning",
        "VP Legal Counsel",
        "VP Digitalization & Buss. Transformation",
        "Managing Director PIS APAC",
        "PT Pertamina Energy Terminal",
        "PT Pertamina Port & Logistics",
        "PT Pertamina Marine Solution",
    ],
}

_ABBREVIATION_TOKENS: dict[str, str] = {
    "opt": "optimization",
    "perf": "performance",
    "apac": "asia pacific",
    "buss": "business",
}

_NORMALIZE_STOPWORDS: set[str] = {
    "pt",
    "tbk",
    "persero",
}


def _normalize_match_text(value: str) -> str:
    if not value:
        return ""
    text = str(value).strip().lower()
    if not text:
        return ""
    text = text.replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", " ", text)
    tokens = []
    for token in text.split():
        if not token:
            continue
        expanded = _ABBREVIATION_TOKENS.get(token, token)
        for expanded_token in expanded.split():
            if expanded_token and expanded_token not in _NORMALIZE_STOPWORDS:
                tokens.append(expanded_token)
    return " ".join(tokens)


_DIRECTORATE_GROUP_BY_NORMALIZED: dict[str, str] = {
    _normalize_match_text(group): group
    for group in DIRECTORATE_KEYWORDS.keys()
}

_DIRECTORATE_KEYWORDS_NORMALIZED: dict[str, list[str]] = {
    group: [_normalize_match_text(keyword) for keyword in keywords]
    for group, keywords in DIRECTORATE_KEYWORDS.items()
}

OTHER_DIRECTORATE_GROUP = "Others"

PIC_CODE_PREFIX = re.compile(r"^(?:[A-Z]{1,6}(?:\.\d{1,6})+|[A-Z]{1,6}\d{1,6})(?:\s*[-\u2013\u2014:]*)", re.ASCII)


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

    def _match_group(source_text: str) -> Optional[str]:
        if not source_text:
            return None
        normalized = _normalize_match_text(source_text)
        if not normalized:
            return None

        direct_group = _DIRECTORATE_GROUP_BY_NORMALIZED.get(normalized)
        if direct_group:
            return direct_group

        for group, keywords in _DIRECTORATE_KEYWORDS_NORMALIZED.items():
            for keyword in keywords:
                if keyword and keyword in normalized:
                    return group
        return None

    matched = _match_group(pic_text)
    if matched:
        return matched

    matched = _match_group(existing_text)
    if matched:
        return matched

    # If it doesn't fit any configured grouping, bucket it into 'Others'.
    return OTHER_DIRECTORATE_GROUP


def _determine_quarter_cutoff(reference_date: date) -> date:
    month = reference_date.month
    year = reference_date.year
    if month <= 3:
        return date(year, 3, 31)
    if month <= 6:
        return date(year, 6, 30)
    if month <= 9:
        return date(year, 9, 30)
    return date(year, 12, 31)


def _clean_and_normalize_df(df: pd.DataFrame) -> pd.DataFrame:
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
