02_Backend_Logic_Processing.md
🧠 Core Logic Instruction (FastAPI + Pandas)
Ini adalah bagian TERPENTING. Tolong implementasikan logika transformasi data ini di fungsi upload_audit_data sebelum data masuk ke MySQL.
1. Library Requirement
Gunakan pandas untuk manipulasi data.
2. Data Cleaning Rules
Status Cleaning:
Jika teks di kolom Excel Status mengandung kata "Closed" (case-insensitive) -> Simpan sebagai 'Closed'.
Selain itu -> Simpan sebagai 'Open'.
Date Parsing:
Pastikan parsing format tanggal Excel (biasanya DD/MM/YYYY) menjadi format MySQL (YYYY-MM-DD).
3. The "Golden Logic" (Rules Bisnis)
A. Logic Penggabungan PIC (Merge)
Gabungkan kolom PIC Auditee 1 sampai PIC Auditee 4 menjadi satu string.
def merge_pics(row):
    pics = [str(row[col]) for col in ['PIC Auditee 1', 'PIC Auditee 2', 'PIC Auditee 3', 'PIC Auditee 4'] if pd.notna(row[col])]
    return ", ".join(pics) # Contoh output: "Budi, Susi, Anto"


B. Logic Deadline
Prioritaskan tanggal revisi.
# Logic Pandas
df['deadline_date'] = df['Revised End Date'].fillna(df['End Date'])


C. Logic Auto-Risk by Aging (Fitur Baru) 🌟
Karena Excel tidak punya kolom Risk, kita hitung otomatis berdasarkan umur temuan (finding_date ke hari ini).
Hitung aging_days = Today - finding_date.
Tentukan risk_level:
Jika aging_days < 30 hari 🟢 -> 'Low'
Jika aging_days 30 s.d 90 hari 🟡 -> 'Medium'
Jika aging_days > 90 hari 🔴 -> 'High'
PENTING: Terapkan logic ini saat upload. Jadi data yang masuk DB sudah punya label Risk yang benar.
4. Upsert Strategy
Gunakan finding_code sebagai kunci unik. Jika data diupload ulang, update field yang berubah saja.
