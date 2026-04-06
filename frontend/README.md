# ACC Frontend (Next.js 14)

Frontend Next.js 14 untuk Audit Monitoring Center.
- Dashboard analytics + drill-down
- Upload dataset Excel
- Findings table (filter, export, view/edit, audit log, notifications)
- Chart Guide (dokumentasi chart yang tampil di dashboard)

## Prasyarat
- Node.js 18+
- Backend FastAPI berjalan (default `http://localhost:8000`)

## Setup
```powershell
cd e:\Cahyo\AuditorDashboard\frontend
npm install
```

Buat `frontend/.env.local`:
```ini
NEXT_PUBLIC_API_BASE=http://localhost:8000

# Jika true: middleware akan meng-gate route (butuh cookie UX) + halaman dashboard memvalidasi session ke backend.
NEXT_PUBLIC_AUTH_ENABLED=false
```

## Run
```powershell
npm run dev
```

## Pages & Fitur
- `/` → redirect ke `/login`
- `/login`
	- Jika backend auth dimatikan (`ACC_AUTH_ENABLED=false`), API mengembalikan 404 untuk `/api/v1/auth/me` dan UI login akan menampilkan info bahwa auth belum aktif.
- `/dashboard`
	- Chart yang tampil saat ini:
		- Directorate Open Load (stacked bar; klik untuk drill-down)
		- Aging Profile (donut; klik bucket untuk drill-down)
		- PIC Workload Snapshot (klik PIC untuk drill-down)
		- Root Cause Breakdown (Recommendation Categories)
	- Inline filters (tanggal/status/directorate) per chart
- `/upload`
	- Validasi `.xlsx` + nama sheet wajib `Ideagen Internal Audit export d`
	- UI membatasi ukuran file 5 MB (validasi sisi client)
- `/findings`
	- Filter lengkap (directorate/status/risk/origin/company/assignment/function/PIC/date range)
	- Export CSV dan printable view
	- View/Edit finding (memanggil `PATCH /api/v1/findings/{finding_code}`)
	- Audit log (`/api/v1/findings/{finding_code}/logs`) dan notifications (`/api/v1/notifications`)
- `/docs/charts`
	- Chart Guide: penjelasan preprocessing & perhitungan chart yang tampil di dashboard

## Catatan Auth (opsional)
Jika ingin login benar-benar dipakai:
1) Aktifkan backend auth:
```ini
ACC_AUTH_ENABLED=true
ACC_JWT_SECRET=...
ACC_ADMIN_USERNAME=admin
ACC_ADMIN_PASSWORD=...
```
2) Aktifkan gating di frontend:
```ini
NEXT_PUBLIC_AUTH_ENABLED=true
```

Mekanisme UI:
- Next middleware menggunakan cookie UX `acc_logged_in` untuk memblok navigasi ke route selain `/login`.
- Backend tetap menjadi sumber autentikasi sebenarnya via cookie JWT pada domain API (request `fetch` selalu memakai `credentials: 'include'`).

## Styling
- Tailwind CSS dengan tema corporate (navy/gray/red)
- Komponen UI ada di `components/ui/` (Button, Card, Badge, Skeleton, Toast)
