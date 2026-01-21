export type ChartDoc = {
  slug: string;
  title: string;
  subtitle: string;
  relatedComponent: string;
  apiEndpoints: string[];
  excelSheet: string;
  excelColumns: string[];
  preprocessingSteps: string[];
  calculationNotes: string[];
  filterNotes?: string[];
};

const SHEET_NAME = "Ideagen Internal Audit export d";

export const CHART_DOCS: ChartDoc[] = [
  {
    slug: "aging-profile",
    title: "Aging Profile (Donut)",
    subtitle: "Komposisi temuan berdasarkan kedekatan deadline kuartal.",
    relatedComponent: "AgingDonut",
    apiEndpoints: ["GET /api/v1/metrics"],
    excelSheet: SHEET_NAME,
    excelColumns: [
      "Finding Date / Created Date",
      "Deadline / Revised End Date / End Date",
      "PIC Auditee 1..4 + Revised End Date 1.1..4.3 + End Date PIC 1..4 + Closed Date PIC 1..4",
      "Status (Open/Closed)",
      "Directorate (boleh kosong, bisa diinfer)",
    ],
    preprocessingSteps: [
      "Sheet yang diproses harus bernama persis: 'Ideagen Internal Audit export d'.",
      "Header row dicari otomatis (scan ±15 baris pertama untuk menemukan minimal 3 header standar).",
      "Kolom dinormalisasi (rename), string di-trim, status dinormalisasi jadi Open/Closed.",
      "Deadline utama dihitung sebagai tanggal maksimal dari kandidat deadline (deadline/revised/end + deadline per PIC).",
      "remaining_days disimpan saat upload: (deadline_date - quarter_cutoff).days, di mana quarter_cutoff = akhir kuartal (Q1/Q2/Q3/Q4) pada saat upload.",
    ],
    calculationNotes: [
      "Bucket dihitung dari audit_findings.remaining_days:",
      "- '<30 Days' = remaining_days < 30",
      "- '30-60 Days' = 30 <= remaining_days <= 60",
      "- '>60 Days' = remaining_days > 60",
      "Catatan: bucket ini berdasarkan 'quarter_cutoff' (akhir kuartal), bukan 'hari ini'.",
    ],
    filterNotes: [
      "Filter UI (tanggal, status, directorate) benar-benar diterapkan untuk chart ini via query params ke /api/v1/metrics.",
    ],
  },
  {
    slug: "directorate-aging-load",
    title: "Directorate Aging & Load (Bar)",
    subtitle: "Rata-rata hari open per directorate + beban Open/Closed/Total.",
    relatedComponent: "DirectorateBar",
    apiEndpoints: [
      "GET /api/v1/analytics/directorate-performance",
      "(opsional) GET /api/v1/analytics/directorate-details (drill-down modal)",
    ],
    excelSheet: SHEET_NAME,
    excelColumns: [
      "Directorate",
      "Finding Date / Created Date",
      "Status",
      "PIC Auditee 1..4 (untuk infer directorate bila kolom Directorate tidak konsisten)",
    ],
    preprocessingSteps: [
      "directorate bisa berasal dari kolom 'Directorate' atau diinfer dari 'PIC Name/PIC Auditee' (keyword mapping).",
      "aging_days dihitung saat upload: max((today - finding_date).days, 0).",
      "risk_level juga di-derive dari aging_days (Low <30, Medium 30-90, High >90).",
    ],
    calculationNotes: [
      "avg remaining days (bar) = AVG(audit_findings.remaining_days) untuk status Open (exclude NULL) per directorate.",
      "Open/Closed/Total = COUNT status per directorate.",
      "High Risk Open = COUNT(status='Open' AND risk_level='High') per directorate.",
    ],
    filterNotes: [
      "Query params filter sudah diproses oleh endpoint ini: start_date, end_date, status_filter, directorate_filter.",
      "Endpoint drill-down /api/v1/analytics/directorate-details mendukung start_date & end_date, dan default menampilkan Open findings untuk directorate yang dipilih.",
      "Tambahan: query param bucket untuk filter remaining_days: lt30 | 30-60 | gt60 (contoh: bucket=lt30).",
    ],
  },
  {
    slug: "risk-vs-deadline",
    title: "Risk vs Deadline (Scatter)",
    subtitle: "Radar eskalasi: Days Remaining vs Aging, dengan warna bucket urgensi.",
    relatedComponent: "RiskDeadlineScatter",
    apiEndpoints: ["GET /api/v1/analytics/risk-deadline"],
    excelSheet: SHEET_NAME,
    excelColumns: [
      "Finding Code / Unique Reference",
      "Directorate",
      "Finding Date / Created Date",
      "Deadline / Revised End Date / End Date",
      "Status",
    ],
    preprocessingSteps: [
      "deadline_date dihitung saat upload (lihat chart Aging Profile).",
      "aging_days dihitung saat upload dari finding_date.",
      "status dinormalisasi (Closed jika teks mengandung 'closed' atau 'verified').",
    ],
    calculationNotes: [
      "Backend mengembalikan days_remaining dinamis saat request:",
      "- Jika status != 'Closed': days_remaining = (deadline_date - today).days",
      "- Jika status == 'Closed': days_remaining = 0",
      "Frontend mengelompokkan warna bucket berdasarkan days_remaining (+ pengecekan akhir kuartal untuk '>60 Days').",
    ],
    filterNotes: [
      "Query params filter sudah diproses oleh endpoint ini: start_date, end_date, status_filter, directorate_filter.",
    ],
  },
  {
    slug: "pic-workload",
    title: "PIC Workload Snapshot", 
    subtitle: "Top PIC berdasarkan temuan open, plus deadline terdekat.",
    relatedComponent: "PicWorkloadChart",
    apiEndpoints: ["GET /api/v1/analytics/pic-workload"],
    excelSheet: SHEET_NAME,
    excelColumns: [
      "PIC Auditee 1..4",
      "Status Progress PIC 1..4",
      "Revised End Date 1.1..4.3",
      "End Date PIC 1..4",
      "Closed Date PIC 1..4",
      "Directorate",
      "Finding Code / Unique Reference",
    ],
    preprocessingSteps: [
      "Nama PIC dibersihkan (hapus prefix kode seperti A1/A.1/AB12, dll) dan digabungkan dari PIC Auditee 1..4.",
      "pic_details dibentuk sebagai list JSON per PIC: {name, status, deadline_date}.",
      "Status per PIC berasal dari 'Status Progress PIC x' (Closed jika mengandung 'closed'/'verified').",
      "Deadline per PIC diambil dari kandidat tanggal PIC (revised/end/closed date PIC) dan dipilih yang paling akhir per PIC.",
    ],
    calculationNotes: [
      "Backend mengagregasi semua pic_details dari seluruh findings:",
      "- open/closed/total per PIC berdasarkan status PIC.",
      "- nearest_deadline per PIC = tanggal minimum (paling dekat) di antara deadline_date milik PIC tersebut.",
      "Chart menampilkan TOP 8 PIC berdasarkan open.",
    ],
    filterNotes: [
      "Query params filter sudah diproses oleh endpoint ini: start_date, end_date, status_filter, directorate_filter.",
    ],
  },
  {
    slug: "momentum-opened",
    title: "Momentum (Opened per Month)",
    subtitle: "Tren jumlah temuan yang dibuka per bulan (tanpa garis Closed).",
    relatedComponent: "TrendsAreaChart",
    apiEndpoints: ["GET /api/v1/analytics/trends"],
    excelSheet: SHEET_NAME,
    excelColumns: ["Finding Date / Created Date"],
    preprocessingSteps: [
      "finding_date diparse dari Excel (dayfirst=True) lalu disimpan di DB.",
      "Backend membuat bucket bulanan dengan DATE_FORMAT(finding_date, '%Y-%m-01').",
    ],
    calculationNotes: [
      "opened per bulan = COUNT(*) per period berdasarkan finding_date.",
      "Backend juga menghitung closed per bulan berdasarkan updated_at untuk status Closed, tetapi UI chart saat ini hanya menampilkan opened.",
    ],
    filterNotes: [
      "Query params filter sudah diproses oleh endpoint ini: start_date, end_date, status_filter, directorate_filter.",
      "Catatan: untuk series 'Closed' (walau tidak ditampilkan di UI), filter tanggal diterapkan pada updated_at.",
    ],
  },
  {
    slug: "root-cause",
    title: "Root Cause (Breakdown)",
    subtitle: "Distribusi kategori penyebab/klasifikasi temuan.",
    relatedComponent: "RootCauseBreakdown",
    apiEndpoints: ["GET /api/v1/analytics/root-causes"],
    excelSheet: SHEET_NAME,
    excelColumns: [
      "Origin",
      "Issue Category",
      "Recommendation Category",
    ],
    preprocessingSteps: [
      "Kolom teks di-trim dan null diisi string kosong.",
      "Di API, bucket kosong akan diperlakukan sebagai 'Unspecified'.",
      "Frontend saat ini menampilkan section 'Recommendation Categories'.",
    ],
    calculationNotes: [
      "Aggregation = GROUP BY bucket, COUNT(*) sebagai total.",
      "Bucket = COALESCE(NULLIF(TRIM(field), ''), 'Unspecified').",
    ],
    filterNotes: [
      "Query params filter sudah diproses oleh endpoint ini: start_date, end_date, status_filter, directorate_filter.",
    ],
  },
];

export const CHART_DOC_BY_SLUG: Record<string, ChartDoc> = Object.fromEntries(
  CHART_DOCS.map((doc) => [doc.slug, doc]),
);
