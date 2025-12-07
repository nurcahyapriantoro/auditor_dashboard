# ACC Backend (FastAPI)

FastAPI backend for Audit Command Center. Handles Excel/CSV uploads, data cleaning with Pandas, and MySQL upsert, plus stats and listings.

## Environment
Create `.env` in `backend/`:
```
MYSQL_USER=root
MYSQL_PASSWORD=yourpassword
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DB=audit_db
```

## Setup
```powershell
cd e:\Cahyo\AuditorDashboard\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Initialize DB schema (optional; you can also run `init.sql` in MySQL):
```powershell
python create_tables.py
```

## Run API
```powershell
uvicorn main:app --reload
```

## Endpoints
- `POST /api/v1/upload`: form-data `file` (.xlsx/.csv). Cleans and upserts rows.
- `GET /api/v1/stats`: totals, completion rate, high-risk overdue counts, and open high-risk totals.
- `GET /api/v1/findings`: pagination with `page`, `limit`, optional `search`, `directorate_filter`.

## Expected Columns in Upload
Excel/CSV headers mapped:
- Finding Code -> finding_code
- Directorate -> directorate
- PIC Name -> pic_name
- Issue Title -> issue_title
- Description -> description
- Assignment Name -> assignment_name
- Risk Level -> risk_level (Low|Medium|High)
- Status -> status (Open|Closed)
- Finding Date -> finding_date (YYYY-MM-DD)
- Deadline -> deadline_date (YYYY-MM-DD)
