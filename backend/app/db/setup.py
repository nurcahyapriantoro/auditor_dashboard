from sqlalchemy import text

from app.database import engine


def ensure_deadline_date_column() -> None:
    try:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE audit_findings CHANGE COLUMN deadline deadline_date DATE NULL"))
    except Exception:
        pass

    try:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE audit_findings ADD COLUMN IF NOT EXISTS deadline_date DATE NULL AFTER finding_date"
                )
            )
    except Exception:
        pass


def ensure_status_enum_values() -> None:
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
