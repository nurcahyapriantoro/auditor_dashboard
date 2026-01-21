import * as XLSX from "xlsx-js-style";
import { formatDirectorateLabel } from "./directorate";

type DonutDatum = { name: string; value: number };
type DirectorateDatum = { name: string; value: number; open?: number; closed?: number; total?: number; highRiskOpen?: number };
type RiskPoint = {
  finding_code: string;
  directorate: string;
  risk_level: string;
  status: string;
  finding_date?: string | null;
  deadline_date?: string | null;
  aging_days: number;
  days_remaining: number;
  assignment_name?: string | null;
};
type PicDatum = { pic: string; open: number; closed: number; total: number; nearest_deadline?: string | null };
type TrendDatum = { period: string; opened: number; closed: number };
type RootSection = { title: string; items: { label: string; value: number }[] };

type DashboardStats = {
  total_findings: number;
  completion_rate: number;
  critical_overdue: number;
  high_risk_open: number;
  last_updated_at?: string | null;
  last_uploaded_filename?: string | null;
};

type FilterState = {
  startDate?: string;
  endDate?: string;
  status?: string;
  directorate?: string;
};

type ExportPayload = {
  stats: DashboardStats;
  filters: FilterState;
  donutData: DonutDatum[];
  directorateData: DirectorateDatum[];
  riskDeadlineData: RiskPoint[];
  picWorkloadData: PicDatum[];
  trendData: TrendDatum[];
  rootCauseData: RootSection[];
  overview: {
    openTotal: number;
    closedTotal: number;
    dueSoonCount: number;
    urgentCount: number;
    urgentShare: number;
    highRiskShare: number;
  };
};

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
};

const sheetName = (name: string) => {
  const cleaned = name.replace(/[\/:?*\[\]]/g, " ").trim();
  return cleaned.slice(0, 31) || "Sheet";
};

const ensureRows = (rows: (string | number | null)[][]) => {
  if (rows.length > 0) return rows;
  return [["No data available"]];
};

type CellStyle = NonNullable<XLSX.CellObject["s"]>;

const HEADER_STYLE: CellStyle = {
  font: { bold: true, color: { rgb: "FFFFFFFF" } },
  fill: { patternType: "solid", fgColor: { rgb: "FF0A2A66" } },
  alignment: { vertical: "center", horizontal: "center" },
  border: {
    top: { style: "thin", color: { rgb: "FFFFFFFF" } },
    bottom: { style: "thin", color: { rgb: "FFFFFFFF" } },
    left: { style: "thin", color: { rgb: "FFFFFFFF" } },
    right: { style: "thin", color: { rgb: "FFFFFFFF" } },
  },
};

const TITLE_STYLE: CellStyle = {
  font: { bold: true, sz: 16, color: { rgb: "FFFFFFFF" } },
  fill: { patternType: "solid", fgColor: { rgb: "FF0C48C8" } },
  alignment: { vertical: "center", horizontal: "left" },
};

const SUBTITLE_STYLE: CellStyle = {
  font: { italic: true, color: { rgb: "FF0A2A66" } },
  fill: { patternType: "solid", fgColor: { rgb: "FFE0E7FF" } },
  alignment: { vertical: "center", horizontal: "left" },
};

const TABLE_BORDER_STYLE = { style: "thin", color: { rgb: "FFCBD5F5" } };

const bodyCellStyle: CellStyle = {
  alignment: { vertical: "center", horizontal: "left" },
  border: { top: TABLE_BORDER_STYLE, bottom: TABLE_BORDER_STYLE, left: TABLE_BORDER_STYLE, right: TABLE_BORDER_STYLE },
};

type CustomizeCellArgs = {
  type: "header" | "body";
  row: number;
  col: number;
  bodyIndex: number;
  cell: XLSX.CellObject;
  rowData?: any;
};

const ensureCell = (ws: XLSX.WorkSheet, row: number, col: number) => {
  const ref = XLSX.utils.encode_cell({ r: row, c: col });
  if (!ws[ref]) {
    ws[ref] = { t: "s", v: "" };
  }
  return ws[ref];
};

const applyTitleFormatting = (
  ws: XLSX.WorkSheet,
  totalColumns: number,
  titleRowIndex: number | null,
  subtitleRowIndex: number | null
) => {
  if (!ws["!merges"]) ws["!merges"] = [];
  if (titleRowIndex != null) {
    ws["!merges"].push({ s: { r: titleRowIndex, c: 0 }, e: { r: titleRowIndex, c: Math.max(totalColumns - 1, 0) } });
    ensureCell(ws, titleRowIndex, 0).s = TITLE_STYLE;
  }
  if (subtitleRowIndex != null) {
    ws["!merges"].push({ s: { r: subtitleRowIndex, c: 0 }, e: { r: subtitleRowIndex, c: Math.max(totalColumns - 1, 0) } });
    ensureCell(ws, subtitleRowIndex, 0).s = SUBTITLE_STYLE;
  }
};

const styleTable = (
  ws: XLSX.WorkSheet,
  headerStartRow: number,
  headerRowCount: number,
  options?: { customizeCell?: (args: CustomizeCellArgs) => CellStyle | null | undefined; bodyData?: any[] }
) => {
  if (!ws["!ref"]) return;
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const bodyStartRow = headerStartRow + headerRowCount;
  for (let R = range.s.r; R <= range.e.r; ++R) {
    if (R < headerStartRow) continue;
    const type = R < bodyStartRow ? "header" : "body";
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[cellRef];
      if (!cell) continue;
      const base = type === "header" ? HEADER_STYLE : bodyCellStyle;
      const bodyIndex = R - bodyStartRow;
      const rowData = bodyIndex >= 0 ? options?.bodyData?.[bodyIndex] : undefined;
      const custom = options?.customizeCell?.({ type, row: R, col: C, bodyIndex, cell, rowData });
      cell.s = custom ? { ...base, ...custom } : { ...base };
    }
  }
};

type FinalizeOptions = {
  name: string;
  freezeHeader?: boolean;
  columnWidths?: number[];
  headerRows?: number;
  headerRowIndex?: number;
  autoFilter?: boolean;
  title?: string;
  subtitle?: string;
  customizeCell?: (args: CustomizeCellArgs) => CellStyle | null | undefined;
  bodyData?: any[];
};

const finalizeSheet = (
  wb: XLSX.WorkBook,
  rows: (string | number | null)[][],
  options: FinalizeOptions
) => {
  const safeRows = ensureRows(rows);
  const sheetRows = [...safeRows];
  let headerStartRow = options.headerRowIndex ?? 0;
  let titleRowIndex: number | null = null;
  let subtitleRowIndex: number | null = null;
  if (options.title) {
    sheetRows.unshift([options.title]);
    titleRowIndex = 0;
    headerStartRow += 1;
    if (options.subtitle) {
      sheetRows.splice(1, 0, [options.subtitle]);
      subtitleRowIndex = 1;
      headerStartRow += 1;
    }
    sheetRows.splice(headerStartRow, 0, [" "]); // spacer row
    headerStartRow += 1;
  }
  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  const totalColumns = Math.max(1, ...sheetRows.map((row) => row.length));
  applyTitleFormatting(ws, totalColumns, titleRowIndex, subtitleRowIndex);
  if (options.columnWidths) {
    ws["!cols"] = options.columnWidths.map((wch) => ({ wch }));
  }
  if (options.freezeHeader) {
    const freezeRow = headerStartRow + (options.headerRows ?? 1);
    ws["!freeze"] = { xSplit: 0, ySplit: freezeRow };
  }
  if (options.autoFilter && ws["!ref"]) {
    const range = XLSX.utils.decode_range(ws["!ref"]);
    const filterStart = { r: headerStartRow, c: 0 };
    const filterEnd = { r: range.e.r, c: range.e.c };
    ws["!autofilter"] = { ref: XLSX.utils.encode_range(filterStart, filterEnd) };
  }
  styleTable(ws, headerStartRow, options.headerRows ?? 1, {
    customizeCell: options.customizeCell,
    bodyData: options.bodyData,
  });
  XLSX.utils.book_append_sheet(wb, ws, sheetName(options.name));
};

type AssignmentBucketEntry = {
  assignment: string;
  directorate?: string | null;
  lt30: number;
  mid: number;
  gt60: number;
  total: number;
};

const buildAssignmentAging = (records: RiskPoint[]) => {
  const bucketMap = new Map<string, AssignmentBucketEntry>();
  records.forEach((item) => {
    const assignment = item.assignment_name || item.directorate || item.finding_code;
    const existing = bucketMap.get(assignment) || {
      assignment,
      directorate: item.directorate,
      lt30: 0,
      mid: 0,
      gt60: 0,
      total: 0,
    };
    if (item.aging_days >= 60) existing.gt60 += 1;
    else if (item.aging_days >= 30) existing.mid += 1;
    else existing.lt30 += 1;
    existing.total += 1;
    existing.directorate = existing.directorate || item.directorate;
    bucketMap.set(assignment, existing);
  });
  const entries = Array.from(bucketMap.values()).sort((a, b) => b.total - a.total);
  const rows = [
    [
      "Assignment Name",
      "Directorate",
      "Jatuh Tempo <30",
      "Jatuh Tempo 30-60",
      "Jatuh Tempo >60",
      "Grand Total",
    ],
    ...entries.map((entry) => [
      entry.assignment,
      formatDirectorateLabel(entry.directorate ?? "-"),
      entry.lt30,
      entry.mid,
      entry.gt60,
      entry.total,
    ]),
  ];
  if (entries.length) {
    const totals = entries.reduce(
      (acc, curr) => ({
        lt30: acc.lt30 + curr.lt30,
        mid: acc.mid + curr.mid,
        gt60: acc.gt60 + curr.gt60,
        total: acc.total + curr.total,
      }),
      { lt30: 0, mid: 0, gt60: 0, total: 0 }
    );
    rows.push([
      "Grand Total",
      "",
      totals.lt30,
      totals.mid,
      totals.gt60,
      totals.total,
    ]);
  }
  return { rows, entries };
};

export function exportDashboardToExcel(payload: ExportPayload) {
  if (typeof window === "undefined") return;
  const wb = XLSX.utils.book_new();
  const timestamp = new Date();

  const { rows: assignmentRows, entries: assignmentEntries } = buildAssignmentAging(payload.riskDeadlineData);

  const topDirectorate = [...payload.directorateData].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  const topAssignment = assignmentEntries[0];
  const urgentAssignment = assignmentEntries.sort((a, b) => b.lt30 - a.lt30)[0];
  const topPic = [...payload.picWorkloadData].sort((a, b) => (b.open ?? 0) - (a.open ?? 0))[0];
  const topRoot = payload.rootCauseData[0]?.items?.[0];

  const insightsRows = [
    ["Insight", "Value", "Context"],
    [
      "Top Aging Directorate",
      topDirectorate ? `${formatDirectorateLabel(topDirectorate.name)} (${topDirectorate.value} days)` : "-",
      "Highest average days open from Directorate chart",
    ],
    [
      "Most Active Assignment",
      topAssignment ? `${topAssignment.assignment} (${topAssignment.total} findings)` : "-",
      "Total findings grouped by assignment name",
    ],
    [
      "<30 Days Assignment Hotspot",
      urgentAssignment && urgentAssignment.lt30 > 0
        ? `${urgentAssignment.assignment} (${urgentAssignment.lt30} due <30d)`
        : "No urgent <30d",
      "Assignments with the most urgent (<30 days) findings",
    ],
    [
      "PIC With Most Open",
      topPic ? `${topPic.pic} (${topPic.open} open)` : "-",
      "Derived from PIC Workload",
    ],
    [
      "Dominant Root Cause",
      topRoot ? `${topRoot.label} (${topRoot.value})` : "-",
      payload.rootCauseData[0]?.title ?? "Root cause distribution",
    ],
  ];

  const summaryRows: (string | number | null)[][] = [
    ["Audit Monitoring Center Export"],
    ["Generated At", timestamp.toLocaleString("en-US", { dateStyle: "long", timeStyle: "short" })],
    ["Last Data Update", payload.stats.last_updated_at ? formatDate(payload.stats.last_updated_at) : "Unknown"],
    [],
    ["Key Metrics", "Value", "Notes"],
    ["Total Findings", payload.stats.total_findings, "All records in current dataset"],
    ["Closed Findings", payload.overview.closedTotal, "Derived from completion % or directorate stats"],
    ["Active Findings", payload.overview.openTotal, "Total Findings - Closed"],
    ["Completion Rate", `${payload.stats.completion_rate}%`, "As provided by backend"],
    ["High Risk Open", payload.stats.high_risk_open, "Currently open with High risk"],
    ["Urgent <30 Days", payload.overview.urgentCount, "<30 days bucket from Aging Profile"],
    ["Urgent Share", `${payload.overview.urgentShare}%`, "Percent of total"],
    ["Due ≤30 Days", payload.overview.dueSoonCount, "Remaining days <= 30"],
    ["High Risk Share vs Active", `${payload.overview.highRiskShare}%`, "High risk compared to active"],
    [],
    ["Applied Filters", "Value"],
    ["Start Date", payload.filters.startDate || "All"],
    ["End Date", payload.filters.endDate || "All"],
    ["Status", payload.filters.status || "All"],
    ["Directorate", payload.filters.directorate || "All"],
  ];
  finalizeSheet(wb, summaryRows, {
    name: "Summary",
    columnWidths: [40, 30, 60],
    headerRows: 1,
    title: "Executive Summary",
    subtitle: "Snapshot of current KPI and active filters",
  });

  const donutTotal = payload.donutData.reduce((acc, curr) => acc + (curr.value ?? 0), 0) || 1;
  const agingRows = [
    ["Aging Bucket", "Findings", "% of Total"],
    ...payload.donutData.map((item) => {
      const percent = `${Math.round(((item.value ?? 0) / donutTotal) * 100)}%`;
      return [item.name, item.value, percent];
    }),
  ];
  finalizeSheet(wb, agingRows, {
    name: "Aging Profile",
    columnWidths: [30, 15, 15],
    freezeHeader: true,
    autoFilter: true,
    title: "Aging Composition",
    subtitle: "Buckets contributed by donut chart",
  });

  finalizeSheet(wb, assignmentRows, {
    name: "Assignments Aging",
    columnWidths: [55, 24, 18, 18, 18, 18],
    freezeHeader: true,
    autoFilter: true,
    title: "Assignment vs Due Buckets",
    subtitle: "Aggregated from Risk vs Deadline data",
    bodyData: assignmentRows.slice(1),
    customizeCell: ({ type, rowData }) => {
      if (type === "body" && Array.isArray(rowData) && rowData[0] === "Grand Total") {
        return {
          font: { bold: true },
          fill: { patternType: "solid", fgColor: { rgb: "FFFEEBC8" } },
        };
      }
      return undefined;
    },
  });

  const directorateRows = [
    ["Directorate", "Avg Remaining Days", "Open", "Closed", "Total", "High Risk Open"],
    ...payload.directorateData.map((item) => [
      formatDirectorateLabel(item.name),
      item.value ?? 0,
      item.open ?? 0,
      item.closed ?? 0,
      item.total ?? (item.open ?? 0) + (item.closed ?? 0),
      item.highRiskOpen ?? 0,
    ]),
  ];
  finalizeSheet(wb, directorateRows, {
    name: "Directorates",
    columnWidths: [40, 20, 15, 15, 15, 18],
    freezeHeader: true,
    autoFilter: true,
    title: "Directorate Performance",
    subtitle: "Ranking by average days open and workload",
  });

  const riskRows = [
    [
      "Finding Code",
      "Assignment Name",
      "Directorate",
      "Risk",
      "Status",
      "Finding Date",
      "Deadline",
      "Aging (Days)",
      "Days Remaining",
    ],
    ...payload.riskDeadlineData.map((item) => [
      item.finding_code,
      item.assignment_name || "-",
      formatDirectorateLabel(item.directorate),
      item.risk_level,
      item.status,
      formatDate(item.finding_date),
      formatDate(item.deadline_date),
      item.aging_days ?? 0,
      item.days_remaining ?? 0,
    ]),
  ];
  finalizeSheet(wb, riskRows, {
    name: "Risk vs Deadline",
    columnWidths: [20, 45, 30, 12, 15, 18, 18, 15, 18],
    freezeHeader: true,
    autoFilter: true,
    title: "Risk vs Deadline Scatter Data",
    subtitle: "Each finding with assignment context",
    bodyData: payload.riskDeadlineData,
    customizeCell: ({ type, col, rowData }) => {
      if (type !== "body" || !rowData) return undefined;
      const record = rowData as RiskPoint;
      if (col === 3) {
        const riskColor =
          record.risk_level === "High"
            ? "FFE31E25"
            : record.risk_level === "Medium"
              ? "FFF97316"
              : "FF2563EB";
        return { fill: { patternType: "solid", fgColor: { rgb: riskColor } }, font: { color: { rgb: "FFFFFFFF" }, bold: true } };
      }
      if (col === 8 && typeof record.days_remaining === "number" && record.days_remaining < 0) {
        return { font: { color: { rgb: "FFE31E25" }, bold: true } };
      }
      if (col === 7 && typeof record.aging_days === "number" && record.aging_days >= 60) {
        return { font: { color: { rgb: "FFF97316" }, bold: true } };
      }
      return undefined;
    },
  });

  const picRows = [
    ["PIC", "Open", "Closed", "Total", "Nearest Deadline"],
    ...payload.picWorkloadData.map((item) => [
      item.pic,
      item.open,
      item.closed,
      item.total,
      formatDate(item.nearest_deadline),
    ]),
  ];
  finalizeSheet(wb, picRows, {
    name: "PIC Workload",
    columnWidths: [35, 12, 12, 12, 20],
    freezeHeader: true,
    autoFilter: true,
    title: "PIC Ownership",
    subtitle: "Open vs closed workload snapshot",
  });

  const trendRows = [
    ["Period", "Opened", "Closed"],
    ...payload.trendData.map((item) => [item.period, item.opened, item.closed]),
  ];
  finalizeSheet(wb, trendRows, {
    name: "Trends",
    columnWidths: [20, 12, 12],
    freezeHeader: true,
    autoFilter: true,
    title: "Monthly Flow",
    subtitle: "Opened vs closed period trend",
  });

  payload.rootCauseData.forEach((section, idx) => {
    const rows = [
      [section.title, "Findings"],
      ...section.items.map((item) => [item.label, item.value]),
    ];
    finalizeSheet(wb, rows, {
      name: `${idx + 1} ${section.title}`,
      columnWidths: [45, 15],
      freezeHeader: true,
      autoFilter: true,
      title: section.title,
      subtitle: "Root cause distribution",
    });
  });

  finalizeSheet(wb, insightsRows, {
    name: "Insights",
    columnWidths: [35, 45, 50],
    freezeHeader: true,
    autoFilter: true,
    title: "Curated Insights",
    subtitle: "Key highlights auto-generated from dashboard",
  });

  const filename = `audit-dashboard_${timestamp.toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, filename);
}
