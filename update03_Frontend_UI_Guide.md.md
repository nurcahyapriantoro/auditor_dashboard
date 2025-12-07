03_Frontend_UI_Guide.md

1. Kolom Tabel (Findings Table)
Tampilkan kolom berikut di tabel frontend:
ID & Risk: Tampilkan Badge Risk (Low/Med/High) hasil kalkulasi backend.
Direktorat / PIC: Tampilkan hasil merge PIC (truncate jika terlalu panjang, misal: "Budi, Susi...").
Judul Temuan: issue_title.
Durasi (Hari): Tampilkan aging_days.
Conditional Styling: Jika > 90 hari, warnai teks merah tebal.
Status: Badge (Open/Closed).
Aksi: Dropdown Menu (Lihat Rincian, Perbarui Status).
2. Dashboard Charts (Visualisasi)
High Risk Open: Ambil count WHERE risk_level='High' AND status='Open'.
Directorate Response Lag: Group by directorate, average aging_days.
Aging Profile: Donut Chart (<30 Days, 30-90 Days, >90 Days).
3. Filter Component
Pastikan filter bisa memilah berdasarkan:
Risk Level (Low/Med/High)
Direktorat
Status
