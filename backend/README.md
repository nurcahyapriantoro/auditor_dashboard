# ACC Backend (FastAPI)

Backend FastAPI untuk Audit Monitoring Center.
- Upload dataset Excel → normalisasi + perhitungan kolom turunan → simpan ke MySQL
- Menyediakan endpoint dashboard, tabel findings, drill-down analytics, audit log, dan notifications

## Prasyarat
- Python 3.11+
- MySQL 8.x

## Environment Variables
Buat file `.env` (boleh di root repo atau di `backend/`). Backend akan memuat `.env` terdekat.

### 1) Database (wajib)
```ini
MYSQL_USER=audit
MYSQL_PASSWORD=secure-password
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DB=audit_db
```

### 2) CORS & Host (disarankan)
```ini
# Comma-separated origins. Harus cocok dengan origin frontend.
ACC_FRONTEND_ORIGINS=http://localhost:3000

# Trusted hosts untuk request Host header.
ACC_ALLOWED_HOSTS=localhost,127.0.0.1
```

### 3) Upload & Cache (opsional)
```ini
# Limit maksimum upload di backend (MB). Default 25.
ACC_MAX_UPLOAD_MB=25

# Redis opsional untuk cache /api/v1/metrics
REDIS_URL=redis://localhost:6379/0
```

### 4) Auth admin (opsional)
Jika diaktifkan, semua `/api/v1/*` (kecuali `/api/v1/auth/*`) butuh cookie JWT.
```ini
ACC_AUTH_ENABLED=false

# Wajib jika ACC_AUTH_ENABLED=true
ACC_JWT_SECRET=change-me-to-a-long-random-string
ACC_ADMIN_USERNAME=admin

# Pilih salah satu:
ACC_ADMIN_PASSWORD=YourPasswordHere
# atau (bcrypt hash)
ACC_ADMIN_PASSWORD_HASH=$2b$12$...

# Cookie settings
ACC_AUTH_COOKIE_NAME=acc_admin_token
ACC_COOKIE_SECURE=false
ACC_COOKIE_SAMESITE=lax

# Token TTL (menit). Default 720 (12 jam)
ACC_TOKEN_TTL_MINUTES=720
```

Generate bcrypt hash (opsional):
```powershell
python -c "from passlib.context import CryptContext; print(CryptContext(schemes=['bcrypt']).hash('YourPasswordHere'))"
```

### 5) Docs & Rate limit (opsional)
```ini
ACC_DISABLE_DOCS=false
ACC_RATE_LIMIT_ENABLED=true
ACC_RATE_LOGIN_PER_MIN=10
ACC_RATE_UPLOAD_PER_MIN=5
```

## Setup & Run (Windows)
```powershell
cd e:\Cahyo\AuditorDashboard\backend
python -m venv .venv
\.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Catatan: tabel DB dibuat otomatis saat startup (`Base.metadata.create_all`). Jika butuh, bisa juga menjalankan:
```powershell
python create_tables.py
```

## Upload Dataset (aturan aktual)
- Endpoint: `POST /api/v1/upload` (multipart form-data `file`)
- File **wajib `.xlsx`**
- Nama sheet **wajib**: `Ideagen Internal Audit export d`
- Perilaku: setelah file berhasil diparse & divalidasi, backend akan:
	- menghapus `audit_findings` (dan best-effort menghapus `audit_finding_logs` + `notifications`), lalu
	- insert semua baris hasil normalisasi

Kolom penting yang dibaca/diolah (akan di-normalize dari header Excel):
- Finding Code / Unique Reference
- Finding Date / Created Date
- Deadline / Revised End Date / End Date
- Status
- Directorate (boleh kosong; dapat di-infer dari PIC)
- PIC Auditee 1..4 + Status Progress PIC 1..4 + tanggal-tanggal PIC

Kolom turunan yang dihitung saat upload:
- `deadline_date` (maks kandidat deadline)
- `remaining_days` (relatif akhir kuartal saat upload)
- `aging_days` (relatif hari ini saat upload; Closed jadi 0)
- `risk_level` (Low/Medium/High dari aging_days)
- `pic_details` (list JSON per PIC)

## Endpoint Utama
Swagger biasanya tersedia di `http://localhost:8000/docs`.

### Health & Auth
- `GET /health`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`

### Dashboard & Findings
- `GET /api/v1/stats`
- `GET /api/v1/findings`
	- Query: `page`, `limit`, `search`, `directorate_filter`, `status_filter`, `risk_filter`, `origin_filter`, `company_filter`, `assignment_name_filter`, `assignment_period_filter`, `function_filter`, `pic_filter`, `start_date`, `end_date`
- `PATCH /api/v1/findings/{finding_code}`
	- Menulis audit log + (jika status/deadline berubah) membuat notification
	- `remaining_days` akan dihitung ulang relatif akhir kuartal *saat update*
- `GET /api/v1/findings/filter-options`
- `GET /api/v1/findings/{finding_code}/logs`

### Charts & Drill-down
- `GET /api/v1/metrics` (dapat cache Redis)
- `GET /api/v1/analytics/aging-profile-details`
- `GET /api/v1/analytics/directorate-performance`
- `GET /api/v1/analytics/directorate-details`
- `GET /api/v1/analytics/pic-workload`
- `GET /api/v1/analytics/pic-details`
- `GET /api/v1/analytics/root-causes`

### Lainnya
- `GET /api/v1/notifications`
- `POST /api/v1/notifications/{notification_id}/read`
