from datetime import date, datetime

from sqlalchemy import text

from app.database import engine, Base
from app.models import AuditFinding, AuditFindingLog, Notification  # ensure models are registered


def _column_exists(connection, table: str, column: str) -> bool:
    result = connection.execute(
        text(
            """
            SELECT COUNT(*)
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = :table_name
              AND COLUMN_NAME = :column_name
            """
        ),
        {"table_name": table, "column_name": column},
    ).scalar()
    return bool(result)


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


def run():
    print("Ensuring core tables exist...")
    Base.metadata.create_all(bind=engine)

    print("Applying schema adjustments...")
    statements = [
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS description TEXT NULL AFTER issue_title
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS assignment_name VARCHAR(255) NULL AFTER description
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS pic_details JSON NULL AFTER pic_name
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS origin VARCHAR(150) NULL AFTER description
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS recommendation_category VARCHAR(255) NULL AFTER origin
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS issue_category VARCHAR(255) NULL AFTER recommendation_category
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS assignment_period VARCHAR(100) NULL AFTER issue_category
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS company VARCHAR(150) NULL AFTER assignment_name
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS function VARCHAR(150) NULL AFTER company
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS deadline_date DATE NULL AFTER finding_date
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS remaining_days INT NULL AFTER deadline_date
        """,
        """
        ALTER TABLE audit_findings
        ADD COLUMN IF NOT EXISTS aging_days INT NOT NULL DEFAULT 0 AFTER deadline_date
        """,
        """
        ALTER TABLE audit_findings
        MODIFY COLUMN finding_code VARCHAR(100) NOT NULL
        """,
        """
        ALTER TABLE audit_findings
        MODIFY COLUMN pic_name TEXT NULL
        """,
        """
        ALTER TABLE audit_findings
        MODIFY COLUMN risk_level ENUM('Low','Medium','High') NOT NULL DEFAULT 'Medium'
        """,
        """
        ALTER TABLE audit_findings
        MODIFY COLUMN status ENUM('Open','Closed') NOT NULL DEFAULT 'Open'
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_risk_level ON audit_findings (risk_level)
        """,
        """
        CREATE INDEX IF NOT EXISTS idx_deadline_date ON audit_findings (deadline_date)
        """,
        """
        ALTER TABLE audit_finding_logs
        MODIFY COLUMN details JSON NULL
        """,
    ]

    with engine.begin() as connection:
        if _column_exists(connection, "audit_findings", "deadline"):
            try:
                connection.execute(
                    text(
                        """
                        ALTER TABLE audit_findings
                        CHANGE COLUMN deadline deadline_date DATE NULL
                        """
                    )
                )
            except Exception as exc:  # pragma: no cover - safe guard for idempotency
                print(f"  Skipped statement due to error: {exc}")

        for stmt in statements:
            try:
                connection.execute(text(stmt))
            except Exception as exc:  # pragma: no cover - safe guard for idempotency
                print(f"  Skipped statement due to error: {exc}")

        cutoff = _determine_quarter_cutoff(datetime.utcnow().date())
        try:
            connection.execute(
                text(
                    """
                    UPDATE audit_findings
                    SET remaining_days = CASE
                        WHEN deadline_date IS NULL THEN NULL
                        ELSE DATEDIFF(deadline_date, :cutoff)
                    END
                    """
                ),
                {"cutoff": cutoff},
            )
            print("  Remaining days recalculated using current quarter cutoff.")
        except Exception as exc:  # pragma: no cover - safe guard for idempotency
            print(f"  Skipped remaining_days recalculation due to error: {exc}")

    print("Schema update completed.")
if __name__ == "__main__":
    run()
