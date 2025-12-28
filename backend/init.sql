CREATE DATABASE IF NOT EXISTS audit_db;
USE audit_db;

CREATE TABLE IF NOT EXISTS audit_findings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    finding_code VARCHAR(100) UNIQUE NOT NULL,
    directorate VARCHAR(100) NOT NULL,
    pic_name TEXT NULL,
    pic_details JSON NULL,
    issue_title TEXT NOT NULL,
    description TEXT NULL,
    origin VARCHAR(150) NULL,
    recommendation_category VARCHAR(255) NULL,
    issue_category VARCHAR(255) NULL,
    assignment_period VARCHAR(100) NULL,
    assignment_name VARCHAR(255) NULL,
    company VARCHAR(150) NULL,
    function VARCHAR(150) NULL,
    risk_level ENUM('Low', 'Medium', 'High') NOT NULL DEFAULT 'Medium',
    status ENUM('Open', 'Closed') NOT NULL DEFAULT 'Open',
    finding_date DATE NOT NULL,
    deadline_date DATE NULL,
    remaining_days INT NULL,
    aging_days INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_directorate (directorate),
    INDEX idx_status (status),
    INDEX idx_risk_level (risk_level),
    INDEX idx_deadline_date (deadline_date)
);
