01_Architecture_Database.md
🎯 Project Overview
Nama Project: Audit Command Center (ACC)
Tujuan: Sistem monitoring temuan audit internal yang memungkinkan user mengupload file Excel/CSV, memproses data secara otomatis, menyimpannya ke database MySQL, dan menampilkannya dalam bentuk dashboard interaktif.
Target Output: Web Application (Next.js + FastAPI) & Power BI Integration.
🛠 Tech Stack Definition
Database: MySQL 8.0+ (Relational DB).
Backend: Python FastAPI (High Performance API).
Data Processing: Pandas (Excel manipulation).
Frontend: Next.js 14 (App Router), Tailwind CSS, Shadcn/UI.
Visualization: Recharts (Web), Power BI (External).
💾 Database Schema Design (MySQL Version)
Instruksikan pembuatan tabel dengan struktur berikut. Gunakan snake_case untuk penamaan kolom.
Table 1: audit_findings
Tabel utama untuk menyimpan seluruh data raw dari Excel.
Column Name
Data Type
Constraint
Description
id
INT
PRIMARY KEY, AUTO_INCREMENT
Unique Identifier
finding_code
VARCHAR(50)
UNIQUE, NOT NULL
Contoh: IA-2024-001
directorate
VARCHAR(100)
NOT NULL
Contoh: Commercial, Finance, HSSE
pic_name
VARCHAR(100)
NULLable
Nama Manager/PIC
issue_title
TEXT
NOT NULL
Judul temuan audit
risk_level
ENUM
('Low', 'Medium', 'High', 'Critical')
Tingkat risiko
status
ENUM
('Open', 'Closed')
Status temuan
finding_date
DATE
NOT NULL
Tanggal temuan dibuat
created_at
TIMESTAMP
DEFAULT CURRENT_TIMESTAMP
Tanggal upload data
updated_at
TIMESTAMP
DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
Tanggal update terakhir

Calculated Logic
Logic ini akan dihandle di Backend atau SQL View:
aging_days: DATEDIFF(NOW(), finding_date) (Hanya valid jika Status = 'Open').
is_overdue: Boolean. True jika aging_days > 60.
📝 SQL Initialization Script (MySQL Compatible)
Copy dan jalankan script ini di MySQL Workbench atau phpMyAdmin:
CREATE DATABASE IF NOT EXISTS audit_db;
USE audit_db;

CREATE TABLE IF NOT EXISTS audit_findings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    finding_code VARCHAR(50) UNIQUE NOT NULL,
    directorate VARCHAR(100) NOT NULL,
    pic_name VARCHAR(100),
    issue_title TEXT NOT NULL,
    risk_level ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL,
    status ENUM('Open', 'Closed') NOT NULL,
    finding_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_directorate (directorate),
    INDEX idx_status (status)
);


