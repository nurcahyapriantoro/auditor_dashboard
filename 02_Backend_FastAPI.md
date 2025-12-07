02_Backend_FastAPI.md
🚀 Backend Development Instructions
Buat service backend menggunakan FastAPI. Fokus utama adalah endpoint untuk menerima file Excel, membersihkan data menggunakan Pandas, dan menyimpannya ke MySQL.
📦 Dependencies & Drivers
Instalasi library yang wajib digunakan:
fastapi, uvicorn (Server)
sqlalchemy (ORM Core)
pymysql (Driver MySQL murni Python) atau mysql-connector-python
pandas, openpyxl (Data Processing)
python-multipart (File Upload)
⚙️ Core Functions Workflow
Database Connection Setup
Gunakan SQLAlchemy dengan connection string format MySQL:
DATABASE_URL = "mysql+pymysql://username:password@localhost:3306/audit_db"
1. Function: upload_audit_data
Endpoint: POST /api/v1/upload
Input: File (.xlsx atau .csv)
Workflow:
Receive File: Terima file dari request form-data.
Validate Extension: Cek apakah file berakhiran .xlsx atau .csv. Jika tidak, return 400.
Read into DataFrame: Gunakan pd.read_excel() atau pd.read_csv().
Data Cleaning (Pandas):
Rename kolom Excel agar sesuai dengan nama kolom tabel MySQL (misal: "Risk Level" -> "risk_level").
Validasi data risk_level dan status agar sesuai dengan ENUM MySQL.
Convert finding_date ke format YYYY-MM-DD.
Upsert Logic (MySQL Specific):
Iterasi row dataframe.
Gunakan logika "Insert, if duplicate key (finding_code) -> Update".
Di SQLAlchemy bisa menggunakan dialects.mysql.insert dengan .on_duplicate_key_update().
Response: Return JSON { "status": "success", "rows_processed": 50 }.
2. Function: get_dashboard_stats
Endpoint: GET /api/v1/stats
Workflow:
Query SQL Aggregation:
total_findings: SELECT COUNT(*) FROM audit_findings
completion_rate: (Closed / Total) * 100
critical_overdue: SELECT COUNT(*) WHERE risk_level='High' AND DATEDIFF(NOW(), finding_date) > 60
Return JSON object.
3. Function: get_findings_list
Endpoint: GET /api/v1/findings
Parameters: page, limit, search, directorate_filter
Workflow:
Bangun query dinamis berdasarkan filter.
Gunakan LIMIT dan OFFSET untuk pagination MySQL.
Hitung aging di level aplikasi atau query (DATEDIFF).
Return list data + metadata pagination (total pages).
🧬 Pydantic Models
from pydantic import BaseModel
from datetime import date
from typing import Optional, Literal

class AuditFindingBase(BaseModel):
    finding_code: str
    directorate: str
    issue_title: str
    risk_level: Literal['Low', 'Medium', 'High', 'Critical']
    status: Literal['Open', 'Closed']
    finding_date: date

class DashboardStats(BaseModel):
    total_findings: int
    completion_rate: float
    critical_overdue: int
    high_risk_open: int


