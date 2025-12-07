from app.database import engine, Base
from app.models import AuditFinding 

print("Sedang membuat tabel di database MySQL...")

try:
    Base.metadata.create_all(bind=engine)
    print("BERHASIL! Tabel 'audit_findings' telah dibuat.")
    print("Tables created successfully.")
except Exception as e:
    print(f"GAGAL: {e}")