04_Integration_Checklist.md
✅ Langkah Eksekusi untuk AI Agent
Backend First:
Update models.py dengan kolom baru (risk_level, deadline_date, pic_name).
Jalankan migrasi database (atau create_tables.py).
Update main.py -> fungsi upload dengan logic Pandas (Merge PIC & Calc Risk).
Frontend Update:
Sesuaikan columns.tsx (TanStack Table) untuk menerima data pic_name dan risk_level.
Update teks headline sesuai panduan Copywriting.
Pastikan Badge warna Risk sesuai logika (Low=Hijau, Med=Kuning, High=Merah).
Testing Scenario:
Upload file CSV "Ideagen".
Cek Database: Apakah kolom risk_level terisi otomatis? (Harusnya tidak ada yang NULL).
Cek Database: Apakah kolom pic_name berisi gabungan nama?
Cek Frontend: Apakah grafik dashboard merefleksikan jumlah High Risk yang benar?
