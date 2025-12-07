04_Integration_Logic.md
🔗 Integration & State Management
Dokumen ini menghubungkan Frontend (Next.js) dengan Backend (FastAPI).
 Data Fetching Strategy
Gunakan TanStack Query (React Query) untuk manajemen state server.
Alasan: Caching otomatis, handling loading state, dan re-fetching mudah saat data berubah.
🧠 Client-Side Logic Workflow
1. Upload Logic (Hook: useUploadAudit)
// Pseudo-code logic
const handleUpload = async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await axios.post(`${API_URL}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    toast.success("Data berhasil diimport!");
    // Invalidate query agar dashboard refresh otomatis
    queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
  } catch (error) {
    toast.error("Format Excel tidak sesuai template.");
  }
}


2. Dashboard Logic (Hook: useDashboardStats)
Panggil endpoint /stats saat halaman load.
Gunakan data JSON response untuk mengisi props pada komponen StatsCard dan Recharts.
Data Transformation for Charts:
Backend mungkin mengirim raw data. Frontend perlu mengubahnya menjadi format Recharts: [{ name: 'Finance', value: 10 }, { name: 'HSSE', value: 5 }].
3. Table Logic (Hook: useFindings)
Implementasikan Server-side Pagination.
Kirim param page dan limit ke API setiap kali user klik "Next Page".
Implementasikan Debounce pada Search bar (tunggu 500ms sebelum request API) agar tidak spam request.
🛡️ Error Handling
Network Error: Tampilkan UI "Gagal memuat data, periksa koneksi".
Empty State: Jika tabel kosong, tampilkan ilustrasi "Belum ada data audit".
