# Auditor Dashboard Platform

Comprehensive audit command center composed of a FastAPI backend, a Next.js frontend, and MySQL storage. The system centralizes audit findings, tracks remediation progress, and surfaces KPIs for executive dashboards or Power BI reports.

## Architecture
- **Data ingestion**: Analysts upload `.xlsx` or `.csv` files through the frontend; files are posted to the FastAPI `/api/v1/upload` endpoint, parsed with Pandas, and upserted into MySQL.
- **Core services**: FastAPI exposes REST endpoints for stats and paginated findings. SQLAlchemy handles persistence; optional Redis can be added for caching.
- **Presentation layer**: Next.js 14 app renders the dashboard, findings table, and upload workflow using Tailwind CSS and reusable UI primitives.
- **Reporting**: Power BI dashboards (see `05_PowerBI_Setup`) can query the same MySQL instance for enterprise reporting.

```
┌──────────┐     Upload/API      ┌───────────┐      SQL      ┌─────────┐
│ Frontend │ ─────────────────▶ │ FastAPI   │ ─────────────▶ │ MySQL DB │
└──────────┘     JSON/CSV        │ Services  │   ORM sync     └─────────┘
                     ▲            └───────────┘        │
                     │                                 ▼
                 Power BI                       Executive Reports
```

## Documentation Map
- `01_Arsitektur_Database`: Entity definitions, relationships, indexing strategy.
- `02_Backend_FastAPI` and `update02_Backend_Logic_Processing`: Service design, request validation, and batch processing rules.
- `03_Frontend_NextJS` and `update03_Frontend_UI_Guide`: UI wireframes, navigation flows, and styling guidance.
- `04_Integration_Logic` and `update04_Integration_Checklist`: End-to-end data flow, integration test matrix.
- `05_PowerBI_Setup`: Power BI workspace configuration and dataset refresh schedule.
- `update01_Database_Schema_MySQL copy 2`: Latest schema modifications pending rollout.

## Repository Layout
```
backend/   FastAPI service, SQLAlchemy models, schema migration helpers
frontend/  Next.js 14 application with Tailwind styling and reusable UI
.env       Root-level environment variables (ignored by git)
```
Refer to nested `README.md` files inside `backend/` and `frontend/` for module-level details.

## Prerequisites
- Python 3.11+ with virtual environment support
- Node.js 18+ and npm
- MySQL 8.x server (local or managed). Ensure UTF-8 collation.
- Git LFS (optional) if you expect to version large sample files later.

## Environment Configuration
1. Duplicate `.env.example` files if you maintain them, or create new ones as shown below.
2. Root-level `.env` can hold shared secrets (ignored by git). For local development:
   ```ini
   MYSQL_USER=root
   MYSQL_PASSWORD=yourpassword
   MYSQL_HOST=127.0.0.1
   MYSQL_PORT=3306
   MYSQL_DB=audit_db
   ```
3. Backend `.env` overrides take precedence; see `backend/README.md` for the minimal split if desired.
4. Frontend `.env.local`:
   ```ini
   NEXT_PUBLIC_API_BASE=http://localhost:8000
   ```

## Database Setup
1. Start MySQL and create a user with `CREATE USER 'audit'@'%' IDENTIFIED BY 'secure-password';` and grant schema privileges.
2. Apply the schema via either:
   - `backend/init.sql` executed in your MySQL client; or
   - `python backend/create_tables.py` after configuring the backend `.env`.
3. (Optional) Load sample findings located in `backend/app/samples/` using the upload endpoint to verify ingestion.

## Backend Installation & Run
```powershell
cd E:\Cahyo\AuditorDashboard\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
## API Reference

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Service heartbeat for uptime monitoring. |
| POST | `/api/v1/upload` | Upload CSV or Excel to upsert findings with cleaning and normalization. |
| GET | `/api/v1/stats` | Aggregate dashboard stats: totals, completion rate, critical overdue, high risk open, last updated stamp. |
| GET | `/api/v1/findings` | Paginated findings list with search, directorate, status, risk, origin, company, assignment, function, PIC, and date range filters. |
| PATCH | `/api/v1/findings/{finding_code}` | Update metadata (status, deadlines, descriptions, etc.) and generate audit logs plus notifications. |
| GET | `/api/v1/findings/filter-options` | Precomputed distinct filter dropdown values from the database. |
| GET | `/api/v1/findings/{finding_code}/logs` | Chronological change history for a specific finding. |
| GET | `/api/v1/analytics/directorate-performance` | Totals, open/closed counts, average aging, and high risk open metrics per directorate. |
| GET | `/api/v1/analytics/risk-deadline` | Scatter plot data combining risk, deadlines, and days remaining for deadline tracking. |
| GET | `/api/v1/analytics/pic-workload` | Aggregated workload for each PIC including open/closed split and nearest deadline. |
| GET | `/api/v1/analytics/trends` | Monthly opened vs closed findings trendline. |
| GET | `/api/v1/analytics/root-causes` | Breakdown by origin, issue category, and recommendation category. |
| GET | `/api/v1/metrics` | Aging bucket counts and directorate totals with optional date/status filters (cached when Redis configured). |
| GET | `/api/v1/notifications` | List latest notifications generated by backend automations. |
| POST | `/api/v1/notifications/{notification_id}/read` | Mark a notification as read and return updated state. |

All endpoints support interactive exploration through the autogenerated Swagger UI at `http://localhost:8000/docs`.

## Frontend Installation & Run
```powershell
cd E:\Cahyo\AuditorDashboard\frontend
npm install
npm run dev
```
Available pages:
- `/` Dashboard KPIs, donut chart for aging, directorate bar chart.
- `/findings` Data table with badge indicators, search, filter, and pagination.
- `/upload` Guided drag-and-drop upload with validation feedback.

## Integration & Data Flow Checklist
1. Ensure backend `.env` matches database credentials.
2. Launch backend and confirm health via `http://localhost:8000/docs`.
3. Start frontend; verify `.env.local` points to backend base URL.
4. Upload `backend/app/samples/findings_with_deadlines.csv`; confirm table renders new records.
5. Review Power BI setup documentation if enterprise reporting is required.

## Deployment Notes
- Containerization: build separate images for backend and frontend, inject environment configs at runtime.
- CI/CD: integrate linting (`ruff`, `eslint`) and automated tests before deployment; hooks can be added later.
- Secrets management: never commit `.env`, `.env.local`, or database dumps. Use Azure Key Vault or AWS Secrets Manager in production.

## Troubleshooting
- **Upload fails**: ensure file headers align with mappings in `backend/schemas.py` and dates are `YYYY-MM-DD`.
- **Stats mismatch**: Recompute `aging_days` by reuploading or extend the backend job to Cron/Redis queue.
- **CORS issues**: update FastAPI middleware configuration in `backend/main.py` if hosting domains differ.

## Contributing
1. Branch from `main` and follow conventional commits.
2. Add or update inline docstrings when adjusting data transformations.
3. Include screenshots or sample CSVs in Pull Requests to ease review.

