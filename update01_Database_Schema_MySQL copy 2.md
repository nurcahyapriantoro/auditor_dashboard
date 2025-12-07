01_Database_Schema_MySQL.md
🎯 Project Scope
Membangun "Audit Monitoring Center" yang membaca data Excel, menyimpannya ke MySQL dengan logika bisnis otomatis, dan menampilkannya di Dashboard Next.js.
💾 Database Schema (MySQL)
Buat database bernama audit_db dan tabel audit_findings.
Logic Kolom (Updated)
Kita akan menyimpan SEMUA kolom raw data (untuk backup), tapi kolom di bawah ini adalah yang WAJIB ada strukturnya:
Column Name
Type
Description
id
INT AI
Primary Key
finding_code
VARCHAR(50)
UNIQUE. Dari kolom "Unique Reference".
issue_title
TEXT
Dari kolom "Title".
description
TEXT
Dari kolom "Description".
directorate
VARCHAR(100)
Dari kolom "Directorate".
pic_name
TEXT
Merged Column (Gabungan PIC 1-4).
status
ENUM
'Open', 'Closed'.
finding_date
DATE
Dari "Created Date".
deadline_date
DATE
Logic: Ambil "Revised End Date", jika null ambil "End Date".
risk_level
ENUM
'Low', 'Medium', 'High'. (Auto-calculated by Aging).
aging_days
INT
Selisih hari (Today - Finding Date).
created_at
TIMESTAMP
Default Current Timestamp.

SQL Initialization Script
CREATE TABLE IF NOT EXISTS audit_findings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    finding_code VARCHAR(100) UNIQUE NOT NULL,
    issue_title TEXT,
    description TEXT,
    directorate VARCHAR(100),
    pic_name TEXT,
    status ENUM('Open', 'Closed') DEFAULT 'Open',
    finding_date DATE,
    deadline_date DATE,
    risk_level ENUM('Low', 'Medium', 'High') DEFAULT 'Medium',
    aging_days INT DEFAULT 0,
    assignment_name VARCHAR(255),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


