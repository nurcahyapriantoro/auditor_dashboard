# ACC Backend (FastAPI)

FastAPI backend for Audit Command Center. Handles Excel/CSV uploads, data cleaning with Pandas, and MySQL upsert, plus stats and listings.

## Environment
Create `.env` in `backend/` (you can start from `backend/.env.example`):
```
MYSQL_USER=root
MYSQL_PASSWORD=yourpassword
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DB=audit_db

# (Optional) Admin authentication
# - Leave ACC_AUTH_ENABLED=false to keep the API open (default for local dev)
# - Set ACC_AUTH_ENABLED=true to require login for all /api/v1/* endpoints (except /api/v1/auth/*)
ACC_AUTH_ENABLED=false

# REQUIRED when ACC_AUTH_ENABLED=true
ACC_JWT_SECRET=change-me-to-a-long-random-string
ACC_ADMIN_USERNAME=admin

# Prefer hashed password (bcrypt). Generate a hash with:
#   python -c "from passlib.context import CryptContext; print(CryptContext(schemes=['bcrypt']).hash('YourPasswordHere'))"
ACC_ADMIN_PASSWORD_HASH=

# Simple aliases supported for convenience:
USERNAME=admin
PASSWORD=YourPasswordHere

# Cookie settings
ACC_COOKIE_SECURE=false
ACC_COOKIE_SAMESITE=lax

# CORS (comma-separated). Should match your frontend origin.
ACC_FRONTEND_ORIGINS=http://localhost:3000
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
- `POST /api/v1/upload`: form-data `file` (.xlsx/.csv). Cleans data and replaces the dataset (deletes existing findings, then inserts the uploaded file).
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
