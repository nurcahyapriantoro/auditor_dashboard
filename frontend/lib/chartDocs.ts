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
    subtitle: "Komposisi temuan berdasarkan bucket remaining_days (<30, 30-60, >60) yang dihitung relatif ke akhir kuartal saat upload.",
    relatedComponent: "AgingDonut",
    apiEndpoints: [
      "GET /api/v1/metrics",
      "GET /api/v1/analytics/aging-profile-details (drill-down modal)",
    ],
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
      "Filter UI (tanggal, status, directorate) diterapkan via query params ke /api/v1/metrics.",
      "Klik bucket pada donut membuka drill-down via /api/v1/analytics/aging-profile-details?bucket=<30 Days|30-60 Days|>60 Days (+ filter yang sama).",
    ],
  },
  {
    slug: "directorate-aging-load",
    title: "Directorate Open Load (Stacked Bar)",
    subtitle: "Jumlah temuan Open per directorate, dibagi 3 bucket remaining_days (<30, 30-60, >60).",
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
      "Deadline / Revised End Date / End Date (untuk remaining_days bucket)",
    ],
    preprocessingSteps: [
      "directorate bisa berasal dari kolom 'Directorate' atau diinfer dari 'PIC Name/PIC Auditee' (keyword mapping).",
      "aging_days dihitung saat upload: max((today - finding_date).days, 0) untuk status Open; kalau status jadi Closed (semua PIC closed) maka aging_days diset 0.",
      "risk_level di-derive dari aging_days (Low <30, Medium 30-90, High >90).",
      "remaining_days dihitung relatif ke akhir kuartal saat upload (lihat chart Aging Profile).",
    ],
    calculationNotes: [
      "Stacked bar menggunakan 3 metrik dari /api/v1/analytics/directorate-performance:",
      "- open_lt_30  = COUNT(status='Open' AND remaining_days < 30)",
      "- open_30_60  = COUNT(status='Open' AND 30 <= remaining_days <= 60)",
      "- open_gt_60  = COUNT(status='Open' AND remaining_days > 60)",
      "Total open pada label bar = open_lt_30 + open_30_60 + open_gt_60 (atau field open dari API).",
      "Kartu ringkas di bawah chart juga menampilkan Open/Closed/Total + High Risk Open (risk_level='High' AND status='Open').",
    ],
    filterNotes: [
      "Di dashboard saat ini, filter yang ditampilkan untuk chart ini hanya tanggal (start_date & end_date).",
      "Namun endpoint tetap mendukung status_filter dan directorate_filter bila digunakan dari klien lain.",
      "Klik bar membuka drill-down /api/v1/analytics/directorate-details?directorate=<name>&bucket=<all|lt30|30-60|gt60> (+ start_date & end_date bila dipilih).",
    ],
  },
  {
    slug: "pic-workload",
    title: "PIC Workload Snapshot", 
    subtitle: "Top PIC berdasarkan temuan open, plus deadline terdekat.",
    relatedComponent: "PicWorkloadChart",
    apiEndpoints: [
      "GET /api/v1/analytics/pic-workload",
      "GET /api/v1/analytics/pic-details (drill-down modal)",
    ],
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
      "Klik bar PIC membuka drill-down /api/v1/analytics/pic-details?pic=<name> (+ filter yang sama).",
    ],
  },
  {
    slug: "root-cause",
    title: "Root Cause (Breakdown)",
    subtitle: "Distribusi kategori penyebab/klasifikasi temuan (dashboard saat ini menampilkan Recommendation Categories).",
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
      "Frontend dashboard saat ini menampilkan section 'Recommendation Categories' (section lain tetap tersedia dari API).",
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
