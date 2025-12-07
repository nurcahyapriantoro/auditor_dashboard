05_PowerBI_Setup.md
📊 Power BI Integration Workflow
Panduan ini untuk menghubungkan database MySQL hasil inputan web ke Power BI untuk visualisasi lanjutan.
⚠️ Prerequisite (Wajib Diinstall)
Agar Power BI Desktop bisa berkomunikasi dengan MySQL, kamu wajib menginstall driver ini di laptop/komputer kamu:
MySQL Connector/NET (untuk Windows)
Download dari situs resmi MySQL. Tanpa ini, opsi "MySQL Database" di Power BI mungkin error atau tidak muncul.
🔌 Connection Steps
Buka Power BI Desktop.
Get Data: Klik "Get Data" -> cari "Database" -> pilih MySQL Database.
Connection Config:
Server: 127.0.0.1 atau localhost (jika database di komputer sendiri).
Database: audit_db.
Data Connectivity Mode:
Pilih DirectQuery: Jika ingin data di grafik langsung berubah saat user upload Excel di web (Real-time).
Pilih Import: Jika ingin performa visualisasi sangat cepat (tapi butuh klik "Refresh" manual).
Authentication:
Akan muncul popup kredensial. Pilih tab Database.
Masukkan User Name (misal: root) dan Password MySQL kamu.
Klik Connect.
📈 Visualisasi Recommendation
Buat halaman Report di Power BI yang melengkapi Dashboard Web.
1. Data Modeling (DAX Measures):
Buat measure baru di Power BI (tab Modeling):
Avg Aging = AVERAGE(audit_findings[aging_days])
% Open Findings = DIVIDE(CALCULATE(COUNTROWS(audit_findings), audit_findings[status]="Open"), COUNTROWS(audit_findings))
2. Visuals to Build:
Treemap: Komposisi temuan berdasarkan Directorate.
Gauge Chart: Menampilkan % Completion Rate vs Target (misal 80%).
Matrix: Detail Issue Title dengan conditional formatting (Merah jika Risk=High).
🚀 Publishing & Embedding
Save file .pbix.
Klik Publish di toolbar (login akun Power BI).
Di Power BI Service (Browser), buka report yang baru dipublish.
File -> Embed Report -> Publish to Web (Public) atau Website or Portal.
Copy link <iframe> yang muncul.
Berikan link iframe ini ke developer frontend untuk dipasang di menu "Analytics".
