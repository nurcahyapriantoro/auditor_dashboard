# Auditor Dashboard (Audit Monitoring Center)

Platform monitoring temuan audit berbasis:
- **Backend**: FastAPI + SQLAlchemy + MySQL
- **Frontend**: Next.js 14 + Tailwind (dashboard, upload, findings, chart guide)

Fokus sistem ini adalah *single-source dataset*: setiap kali upload, data temuan yang lama akan di-reset lalu diganti dengan dataset terbaru.

## Deskripsi Umum (Portofolio)
Auditor Dashboard adalah web app untuk memonitor temuan audit secara end-to-end—mulai dari upload dataset Excel, normalisasi & perhitungan metrik (aging, deadline, risk level), penyimpanan ke MySQL, hingga visualisasi dashboard interaktif dan drill-down ke detail temuan. Backend dibangun dengan FastAPI untuk menyediakan API upload, pencarian findings, analytics/metrics, serta audit trail saat data diperbarui. Frontend Next.js menyajikan dashboard, tabel findings dengan filter & export, chart guide, dan autentikasi opsional berbasis cookie JWT.

Keputusan desain utamanya adalah *single-source dataset*: setiap upload menggantikan dataset sebelumnya sehingga angka dashboard dan tabel selalu konsisten dengan sumber terbaru dan mudah direkonsiliasi.

**Highlight**
- Ingestion dataset Excel terstandar (validasi format + normalisasi header)
- Dashboard chart interaktif dengan drill-down (directorate, aging bucket, PIC, root cause)
- Koreksi data temuan via update endpoint + audit log + notifications
- Arsitektur 3-tier sederhana (Next.js ↔ FastAPI ↔ MySQL) yang mudah dioperasikan

## Arsitektur Singkat
1. User upload dataset Excel di UI → backend `/api/v1/upload`
2. Backend melakukan normalisasi (header detection, trimming, infer directorate, hitung deadline/aging/remaining, pic_details)
3. Data disimpan ke MySQL → UI menarik data melalui endpoint stats/findings/analytics

```
┌──────────┐   HTTPS (cookie)   ┌───────────┐      SQL      ┌─────────┐
│ Next.js  │ ────────────────▶ │ FastAPI    │ ───────────▶ │ MySQL DB │
│ Frontend │   /api/v1/*        │ Backend    │              └─────────┘
└──────────┘                    └───────────┘
```

## Quickstart (Windows)

### 1) Siapkan MySQL
Buat database dan user (contoh):
```sql
CREATE DATABASE audit_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'audit'@'%' IDENTIFIED BY 'secure-password';
GRANT ALL PRIVILEGES ON audit_db.* TO 'audit'@'%';
FLUSH PRIVILEGES;
```

### 2) Konfigurasi environment
Tidak ada `.env.example` di repo ini. Buat file `.env` (boleh di root repo atau di folder `backend/` — backend akan mencari `.env` terdekat).

Minimal untuk koneksi DB:
```ini
MYSQL_USER=audit
MYSQL_PASSWORD=secure-password
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DB=audit_db
```

Frontend (buat `frontend/.env.local`):
```ini
NEXT_PUBLIC_API_BASE=http://localhost:8000
NEXT_PUBLIC_AUTH_ENABLED=false
```

### 3) Jalankan backend
```powershell
cd e:\Cahyo\AuditorDashboard\backend
python -m venv .venv
\.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 4) Jalankan frontend
```powershell
cd e:\Cahyo\AuditorDashboard\frontend
npm install
npm run dev
```

## URL Penting
- Backend Swagger: `http://localhost:8000/docs` (bisa dimatikan via `ACC_DISABLE_DOCS=true`)
- Frontend: `http://localhost:3000`
- Chart Guide: `http://localhost:3000/docs/charts`

## Format Dataset Upload (Penting)
- Backend **hanya menerima `.xlsx`**.
- Nama sheet **wajib**: `Ideagen Internal Audit export d`.
- UI upload saat ini membatasi ukuran file **5 MB**, sedangkan backend default **25 MB** (bisa diubah via env).

Catatan perhitungan utama (dihitung saat upload):
- `directorate` dapat di-*infer* dari PIC/keyword mapping.
- `aging_days` = `max(today - finding_date, 0)` (untuk Open; Closed diset 0).
- `risk_level` di-*derive* dari `aging_days`: Low <30, Medium 30–90, High >90.
- `deadline_date` dipilih sebagai tanggal **maksimum** dari kandidat deadline (baseline + deadline per PIC).
- `remaining_days` = `(deadline_date - quarter_cutoff).days`, dengan `quarter_cutoff` = akhir kuartal pada saat upload.

## Fitur Frontend (Saat Ini)
- **Login (opsional)**: `/login` (terpakai jika auth diaktifkan)
- **Dashboard**: `/dashboard`
  - Chart: Directorate Open Load (stacked), Aging Profile (donut), PIC Workload, Root Cause
  - Drill-down modal: klik directorate/bucket/PIC
- **Upload**: `/upload` (validasi ekstensi + nama sheet)
- **Findings**: `/findings`
  - Filter lengkap + export CSV/print
  - View/Edit finding → `PATCH /api/v1/findings/{finding_code}`
  - Audit log dan notifications
- **Chart Guide**: `/docs/charts` (sinkron dengan chart yang tampil di dashboard)

## Konfigurasi Auth (Opsional)
Auth backend menggunakan cookie JWT. Untuk mengaktifkan:
```ini
ACC_AUTH_ENABLED=true
ACC_JWT_SECRET=change-me-to-a-long-random-string
ACC_ADMIN_USERNAME=admin

# Pilih salah satu:
ACC_ADMIN_PASSWORD=YourPasswordHere
# atau
ACC_ADMIN_PASSWORD_HASH=$2b$12$...
```
Jika `ACC_AUTH_ENABLED=true`, set juga di frontend:
```ini
NEXT_PUBLIC_AUTH_ENABLED=true
```

## Endpoint Ringkas
Detail paling akurat ada di Swagger, tapi gambaran cepat:
- `POST /api/v1/upload` (xlsx, reset dataset)
- `GET /api/v1/stats`
- `GET /api/v1/findings` + filter query params
- `PATCH /api/v1/findings/{finding_code}` + audit log + notification
- `GET /api/v1/metrics` (donut buckets + directorate_counts; cache Redis opsional)
- `GET /api/v1/analytics/*` (directorate-performance, directorate-details, aging-profile-details, pic-workload, pic-details, root-causes, trends, risk-deadline)

## Troubleshooting
- Upload ditolak: pastikan file `.xlsx` dan ada sheet `Ideagen Internal Audit export d`.
- 413 (file too large): naikkan `ACC_MAX_UPLOAD_MB` di backend atau kecilkan file.
- CORS/cookie tidak jalan: pastikan `ACC_FRONTEND_ORIGINS` berisi origin frontend (contoh `http://localhost:3000`) dan frontend fetch menggunakan `credentials: 'include'`.



---

<div align="center">

[![Made by CocoTech](https://img.shields.io/badge/Made%20by-CocoTech%20Studio-7C3AED?style=flat-square&logo=vercel&logoColor=white)](https://cocotech.studio)

*Built with passion · [cocotech.studio](https://cocotech.studio)*

</div>