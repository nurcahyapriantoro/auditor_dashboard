03_Frontend_NextJS.md
🎨 Frontend UI Development Instructions
Buat aplikasi web menggunakan Next.js 14 (App Router). Tampilan harus Professional, Clean, & Corporate (Warna dominan: Putih, Navy Blue Pertamina, dan Abu-abu lembut).
🛠 Tech Stack
Framework: Next.js 14
Styling: Tailwind CSS
Components: Shadcn/UI (Button, Card, Table, Badge, Dialog).
Icons: Lucide React.
Charts: Recharts.
📱 Page Structure
1. Dashboard Page (/)
Referensi: Gambar Dashboard (Grafik & Stats).
Components:
Header: Logo Pertamina/Company, Judul "Audit Monitoring Center", User Profile.
Stats Grid: 4 Kartu di atas (Total Temuan, Completion Rate, Critical Overdue, High Risk Open).
Style: Gunakan icon yang relevan, angka besar, dan indikator warna (Merah untuk Overdue, Hijau untuk Completion).
Charts Section:
Bar Chart (Horizontal): "Direktorat Response Lag" / Temuan per Direktorat.
Donut Chart: "Aging Profile" (<30 Days, 30-60 Days, >60 Days).
Table Preview: Cuplikan 5 data terbaru di bawah.
2. Upload Page (/upload)
Referensi: Gambar Halaman Upload yang bersih.
Components:
Central Card: Kartu putih besar di tengah layar.
Dropzone Area: Area garis putus-putus.
Behavior: Saat file didrag, ubah warna border.
Text: "Klik untuk upload atau drag & drop. Support .XLSX, .CSV".
Progress Bar: Tampilkan saat sedang uploading.
Success/Error Toast: Notifikasi hasil upload.
3. Detail Findings Page (/findings)
Referensi: Gambar Tabel Detail.
Components:
Filter Bar: Search ID/Keyword, Filter Directorate, Filter Status.
Data Table:
Columns: ID & Risk (Badge warna), Directorate/PIC, Issue Title, Aging (Hari), Status (Badge), Action (Eye Icon).
Pagination: Previous/Next di bawah.
💅 Styling Guidelines (Tailwind)
Background: bg-slate-50 (Light Gray) untuk body.
Cards: bg-white rounded-xl shadow-sm border border-slate-100.
Text: text-slate-800 (Primary), text-slate-500 (Secondary).
Brand Color: text-blue-900 (untuk Header).
