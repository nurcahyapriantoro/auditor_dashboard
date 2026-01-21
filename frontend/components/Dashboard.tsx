"use client";
import { useEffect, useMemo, useState } from 'react';
import { AgingDonut, DirectorateBar, PicWorkloadChart, RootCauseBreakdown } from "./Charts";
import Card from "./ui/Card";
import Button from "./ui/Button";
import { exportDashboardToExcel } from "../lib/exportDashboard";
import { FileText, CalendarClock } from "lucide-react";
import { formatDirectorateLabel } from "../lib/directorate";
import ChartInlineFilters, { type ChartFilterState } from './ChartInlineFilters';

type DashboardStats = {
  total_findings: number;
  completion_rate: number;
  critical_overdue: number;
  high_risk_open: number;
  last_updated_at?: string | null;
  last_uploaded_filename?: string | null;
};

const DEFAULT_STATS: DashboardStats = {
  total_findings: 0,
  completion_rate: 0,
  critical_overdue: 0,
  high_risk_open: 0,
  last_updated_at: null,
};

type DirectoratePerformanceDatum = {
  name: string;
  value: number;
  open?: number;
  closed?: number;
  total?: number;
  highRiskOpen?: number;
  openLt30?: number;
  open30to60?: number;
  openGt60?: number;
};

type RiskScatterPoint = {
  finding_code: string;
  directorate: string;
  risk_level: "Low" | "Medium" | "High";
  status: string;
  finding_date?: string | null;
  deadline_date?: string | null;
  aging_days: number;
  days_remaining: number;
  assignment_name?: string | null;
};

type PicWorkloadDatum = {
  pic: string;
  open: number;
  closed: number;
  total: number;
  nearest_deadline?: string | null;
};

type PicDetailsItem = {
  finding_code: string;
  directorate?: string | null;
  issue_title?: string | null;
  risk_level?: string | null;
  pic_status: string;
  finding_status?: string | null;
  deadline_date?: string | null;
};

type PicDetailsResponse = {
  pic: string;
  open: number;
  closed: number;
  total: number;
  nearest_deadline?: string | null;
  items: PicDetailsItem[];
};

type TrendDatum = {
  period: string;
  opened: number;
  closed: number;
};

type RootCauseSectionData = {
  title: string;
  items: { label: string; value: number }[];
};

type DirectorateDetailsPic = {
  pic: string;
  open_findings: number;
  high_risk_open: number;
  avg_aging: number;
  max_aging: number;
};

type DirectorateDetailsFinding = {
  finding_code: string;
  issue_title?: string | null;
  risk_level?: string | null;
  status?: string | null;
  finding_date?: string | null;
  deadline_date?: string | null;
  remaining_days?: number | null;
  aging_days: number;
  pics: string[];
};

type DirectorateDetailsResponse = {
  directorate: string;
  open_findings: number;
  pics: DirectorateDetailsPic[];
  findings: DirectorateDetailsFinding[];
  bucket?: string | null;
};

type DirectorateBucketFilter = 'all' | 'lt30' | '30-60' | 'gt60';

type AgingProfileDetailItem = {
  finding_code: string;
  directorate?: string | null;
  issue_title?: string | null;
  pic_name?: string | null;
  pic_details?: any;
  risk_level?: string | null;
  status?: string | null;
  finding_date?: string | null;
  deadline_date?: string | null;
  remaining_days?: number | null;
  aging_days?: number | null;
};

type AgingProfileDetailsResponse = {
  bucket: string;
  total: number;
  limit: number;
  items: AgingProfileDetailItem[];
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export default function DashboardInteractive() {
  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [overviewDonutData, setOverviewDonutData] = useState<{name:string; value:number}[]>([]);
  const [donutData, setDonutData] = useState<{name:string; value:number}[]>([]);
  const [directorateData, setDirectorateData] = useState<DirectoratePerformanceDatum[]>([]);
  const [picWorkloadData, setPicWorkloadData] = useState<PicWorkloadDatum[]>([]);
  const [rootCauseData, setRootCauseData] = useState<RootCauseSectionData[]>([]);

  const [directorateOptions, setDirectorateOptions] = useState<string[]>([]);

  const [donutFilters, setDonutFilters] = useState<ChartFilterState>({ startDate: '', endDate: '', status: '', directorate: '' });
  const [directorateFilters, setDirectorateFilters] = useState<ChartFilterState>({ startDate: '', endDate: '', status: '', directorate: '' });
  const [picFilters, setPicFilters] = useState<ChartFilterState>({ startDate: '', endDate: '', status: '', directorate: '' });
  const [rootCauseFilters, setRootCauseFilters] = useState<ChartFilterState>({ startDate: '', endDate: '', status: '', directorate: '' });

  const [donutLoading, setDonutLoading] = useState(false);
  const [directorateLoading, setDirectorateLoading] = useState(false);
  const [picLoading, setPicLoading] = useState(false);
  const [rootLoading, setRootLoading] = useState(false);

  const [donutError, setDonutError] = useState<string | null>(null);
  const [directorateError, setDirectorateError] = useState<string | null>(null);
  const [picError, setPicError] = useState<string | null>(null);
  const [rootError, setRootError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [directorateDetailOpen, setDirectorateDetailOpen] = useState(false);
  const [directorateDetailLoading, setDirectorateDetailLoading] = useState(false);
  const [directorateDetailError, setDirectorateDetailError] = useState<string | null>(null);
  const [directorateDetail, setDirectorateDetail] = useState<DirectorateDetailsResponse | null>(null);
  const [directorateDetailDirectorate, setDirectorateDetailDirectorate] = useState<string | null>(null);
  const [directorateBucketFilter, setDirectorateBucketFilter] = useState<DirectorateBucketFilter>('all');

  const [picDetailOpen, setPicDetailOpen] = useState(false);
  const [picDetailLoading, setPicDetailLoading] = useState(false);
  const [picDetailError, setPicDetailError] = useState<string | null>(null);
  const [picDetail, setPicDetail] = useState<PicDetailsResponse | null>(null);

  const [agingDetailOpen, setAgingDetailOpen] = useState(false);
  const [agingDetailLoading, setAgingDetailLoading] = useState(false);
  const [agingDetailError, setAgingDetailError] = useState<string | null>(null);
  const [agingDetail, setAgingDetail] = useState<AgingProfileDetailsResponse | null>(null);

  const openAgingBucketDetails = async (bucketName: string) => {
    if (!bucketName) return;
    setAgingDetailOpen(true);
    setAgingDetailLoading(true);
    setAgingDetailError(null);
    setAgingDetail(null);
    try {
      const params = new URLSearchParams({ bucket: bucketName });
      if (donutFilters.startDate) params.set('start_date', donutFilters.startDate);
      if (donutFilters.endDate) params.set('end_date', donutFilters.endDate);
      if (donutFilters.status) params.set('status_filter', donutFilters.status);
      if (donutFilters.directorate) params.set('directorate_filter', donutFilters.directorate);
      const res = await fetch(`${API_BASE}/api/v1/analytics/aging-profile-details?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load aging bucket details');
      setAgingDetail(json as AgingProfileDetailsResponse);
    } catch (e: any) {
      setAgingDetailError(e?.message || 'Failed to load aging bucket details');
    } finally {
      setAgingDetailLoading(false);
    }
  };

  const completionRate = useMemo(() => {
    const rate = Number(stats?.completion_rate ?? 0);
    if (!Number.isFinite(rate)) return 0;
    return Math.round(rate * 10) / 10;
  }, [stats?.completion_rate]);

  const closedTotal = useMemo(() => {
    const total = stats?.total_findings ?? 0;
    return Math.max(0, Math.round((completionRate / 100) * total));
  }, [stats?.total_findings, completionRate]);

  const openTotal = useMemo(() => {
    const total = stats?.total_findings ?? 0;
    return Math.max(total - closedTotal, 0);
  }, [stats?.total_findings, closedTotal]);

  const [overviewRiskDeadlineData, setOverviewRiskDeadlineData] = useState<RiskScatterPoint[]>([]);

  const dueSoonCount = useMemo(() => {
    return overviewRiskDeadlineData.filter((item) => item.status !== 'Closed' && item.days_remaining >= 0 && item.days_remaining <= 30).length;
  }, [overviewRiskDeadlineData]);

  const overviewDonutTotal = useMemo(() => overviewDonutData.reduce((acc, item) => acc + (item.value ?? 0), 0), [overviewDonutData]);

  const urgentCount = useMemo(() => {
    const bucket = overviewDonutData.find((entry) => entry.name.toLowerCase().includes('<30'));
    return bucket?.value ?? 0;
  }, [overviewDonutData]);

  const urgentShare = useMemo(() => {
    if (!overviewDonutTotal) return 0;
    return Math.min(100, Math.round((urgentCount / overviewDonutTotal) * 100));
  }, [overviewDonutTotal, urgentCount]);

  const fetchDirectorateDetails = async (directorateName: string, bucket: DirectorateBucketFilter, reset: boolean) => {
    if (!directorateName) return;
    setDirectorateDetailOpen(true);
    setDirectorateDetailLoading(true);
    setDirectorateDetailError(null);
    if (reset) setDirectorateDetail(null);
    try {
      const params = new URLSearchParams({ directorate: directorateName });
      if (directorateFilters.startDate) params.set('start_date', directorateFilters.startDate);
      if (directorateFilters.endDate) params.set('end_date', directorateFilters.endDate);
      if (bucket !== 'all') params.set('bucket', bucket);

      const res = await fetch(`${API_BASE}/api/v1/analytics/directorate-details?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load directorate details');
      setDirectorateDetail(json as DirectorateDetailsResponse);
    } catch (e: any) {
      setDirectorateDetailError(e?.message || 'Failed to load directorate details');
    } finally {
      setDirectorateDetailLoading(false);
    }
  };

  const openDirectorateDetails = async (directorateName: string) => {
    if (!directorateName) return;
    setDirectorateDetailDirectorate(directorateName);
    await fetchDirectorateDetails(directorateName, directorateBucketFilter, true);
  };

  const applyDirectorateBucketFilter = async (nextBucket: DirectorateBucketFilter) => {
    setDirectorateBucketFilter(nextBucket);
    if (!directorateDetailDirectorate) return;
    await fetchDirectorateDetails(directorateDetailDirectorate, nextBucket, false);
  };

  const openPicDetails = async (picName: string) => {
    if (!picName) return;
    setPicDetailOpen(true);
    setPicDetailLoading(true);
    setPicDetailError(null);
    setPicDetail(null);
    try {
      const params = new URLSearchParams({ pic: picName });
      if (picFilters.startDate) params.set('start_date', picFilters.startDate);
      if (picFilters.endDate) params.set('end_date', picFilters.endDate);
      if (picFilters.status) params.set('status_filter', picFilters.status);
      if (picFilters.directorate) params.set('directorate_filter', picFilters.directorate);
      const res = await fetch(`${API_BASE}/api/v1/analytics/pic-details?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load PIC details');
      setPicDetail(json as PicDetailsResponse);
    } catch (e: any) {
      setPicDetailError(e?.message || 'Failed to load PIC details');
    } finally {
      setPicDetailLoading(false);
    }
  };

  const highRiskShare = useMemo(() => {
    if (!openTotal) return 0;
    return Math.min(100, Math.round(((stats?.high_risk_open ?? 0) / openTotal) * 100));
  }, [openTotal, stats?.high_risk_open]);

  const headlineTotal = stats.total_findings;

  const buildParams = (filters: ChartFilterState) => {
    const params = new URLSearchParams();
    if (filters.startDate) params.set('start_date', filters.startDate);
    if (filters.endDate) params.set('end_date', filters.endDate);
    if (filters.status) params.set('status_filter', filters.status);
    if (filters.directorate) params.set('directorate_filter', filters.directorate);
    return params;
  };

  const loadStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/stats`, { credentials: 'include' });
      const data = await res.json();
      setStats({
        total_findings: data?.total_findings ?? 0,
        completion_rate: data?.completion_rate ?? 0,
        critical_overdue: data?.critical_overdue ?? 0,
        high_risk_open: data?.high_risk_open ?? 0,
        last_updated_at: data?.last_updated_at ?? null,
      });
    } catch {
      setStats(DEFAULT_STATS);
    }
  };

  const loadOverviewMetrics = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/metrics`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load metrics');
      const donut = Object.entries(json.aging_buckets || {}).map(([name, value]: any) => ({ name, value }));
      setOverviewDonutData(donut);
      const dirs = Object.keys(json.directorate_counts || {}).filter(Boolean).sort((a, b) => a.localeCompare(b));
      setDirectorateOptions(dirs);
    } catch {
      setOverviewDonutData([]);
      setDirectorateOptions([]);
    }
  };

  const loadDonut = async (filters: ChartFilterState) => {
    setDonutLoading(true);
    setDonutError(null);
    try {
      const params = buildParams(filters);
      const res = await fetch(`${API_BASE}/api/v1/metrics?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load aging profile');
      const donut = Object.entries(json.aging_buckets || {}).map(([name, value]: any) => ({ name, value }));
      setDonutData(donut);
    } catch (e: any) {
      setDonutError(e?.message || 'Failed to load aging profile');
    } finally {
      setDonutLoading(false);
    }
  };

  const loadDirectorates = async (filters: ChartFilterState) => {
    setDirectorateLoading(true);
    setDirectorateError(null);
    try {
      const params = buildParams(filters);
      const res = await fetch(`${API_BASE}/api/v1/analytics/directorate-performance?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load directorate performance');
      const mapped: DirectoratePerformanceDatum[] = Array.isArray(json)
        ? json.map((item: any) => ({
            name: item.directorate || 'Unassigned',
            value: item.open ?? 0,
            open: item.open ?? 0,
            closed: item.closed ?? 0,
            total: item.total ?? ((item.open ?? 0) + (item.closed ?? 0)),
            highRiskOpen: item.high_risk_open ?? 0,
            openLt30: item.open_lt_30 ?? 0,
            open30to60: item.open_30_60 ?? 0,
            openGt60: item.open_gt_60 ?? 0,
          }))
        : [];
      setDirectorateData(mapped);
    } catch (e: any) {
      setDirectorateError(e?.message || 'Failed to load directorate performance');
    } finally {
      setDirectorateLoading(false);
    }
  };

  const loadRiskOverview = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/analytics/risk-deadline`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load risk vs deadline');
      const mapped: RiskScatterPoint[] = Array.isArray(json)
        ? json.map((item: any) => ({
            finding_code: item.finding_code,
            directorate: item.directorate,
            risk_level: item.risk_level,
            status: item.status,
            finding_date: item.finding_date ?? null,
            deadline_date: item.deadline_date ?? null,
            aging_days: item.aging_days ?? 0,
            days_remaining: item.days_remaining ?? 0,
            assignment_name: item.assignment_name ?? null,
          }))
        : [];
      setOverviewRiskDeadlineData(mapped);
    } catch {
      setOverviewRiskDeadlineData([]);
    }
  };

  const loadPic = async (filters: ChartFilterState) => {
    setPicLoading(true);
    setPicError(null);
    try {
      const params = buildParams(filters);
      const res = await fetch(`${API_BASE}/api/v1/analytics/pic-workload?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load PIC workload');
      const mapped: PicWorkloadDatum[] = Array.isArray(json)
        ? json.map((item: any) => ({
            pic: item.pic || 'Unassigned',
            open: item.open ?? 0,
            closed: item.closed ?? 0,
            total: item.total ?? ((item.open ?? 0) + (item.closed ?? 0)),
            nearest_deadline: item.nearest_deadline ?? null,
          }))
        : [];
      setPicWorkloadData(mapped);
    } catch (e: any) {
      setPicError(e?.message || 'Failed to load PIC workload');
    } finally {
      setPicLoading(false);
    }
  };


  const loadRootCauses = async (filters: ChartFilterState) => {
    setRootLoading(true);
    setRootError(null);
    try {
      const params = buildParams(filters);
      const res = await fetch(`${API_BASE}/api/v1/analytics/root-causes?${params.toString()}`, { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load root causes');

      const toSection = (title: string, items: any[], key: string): RootCauseSectionData => ({
        title,
        items: (items || [])
          .map((entry) => ({ label: entry[key] || 'Unspecified', value: entry.total ?? 0 }))
          .filter((entry) => entry.value > 0),
      });

      const sections: RootCauseSectionData[] = json
        ? [
            toSection('Recommendation Categories', json.by_recommendation_category || [], 'recommendation_category'),
          ].filter((section) => section.items.length > 0)
        : [];
      setRootCauseData(sections);
    } catch (e: any) {
      setRootError(e?.message || 'Failed to load root causes');
    } finally {
      setRootLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
    loadOverviewMetrics();
    loadRiskOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadDonut(donutFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donutFilters]);

  useEffect(() => {
    loadDirectorates(directorateFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directorateFilters]);

  useEffect(() => {
    loadPic(picFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picFilters]);

  useEffect(() => {
    loadRootCauses(rootCauseFilters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootCauseFilters]);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      exportDashboardToExcel({
        stats,
        filters: {},
        donutData,
        directorateData,
        riskDeadlineData: overviewRiskDeadlineData,
        picWorkloadData,
        trendData: [],
        rootCauseData,
        overview: {
          openTotal,
          closedTotal,
          dueSoonCount,
          urgentCount,
          urgentShare,
          highRiskShare,
        },
      });
    } catch (err) {
      console.error("Failed to export dashboard", err);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-10 space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-navy via-brand-navy/90 to-brand-navy/60 text-white shadow-xl animate-slide-in">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.25),transparent_55%)]" />
        <div className="relative space-y-8 p-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-white">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-emerald-300" />
              Daily validated data
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-sky-300" />
              Real-time API integration
            </div>
          </div>
          <div className="rounded-3xl bg-white/90 p-6 backdrop-blur space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-medium text-brand-navy/70">Overview snapshot (unfiltered)</div>
              <Button variant="secondary" onClick={handleExport} disabled={exporting}>
                {exporting ? "Exporting..." : "Export Excel"}
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-2">
              <Card className="relative overflow-hidden bg-white shadow-none">
                <div className="absolute inset-0 bg-gradient-to-br from-brand-navy/10 to-white" />
                <div className="relative space-y-3 text-brand-navy">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-brand-navy p-3 text-white shadow-lg shadow-brand-navy/30">
                      <FileText size={22} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-xs uppercase text-slate-500">Total Findings</p>
                      <p className="text-2xl font-semibold">{headlineTotal}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span>Closed: <span className="font-semibold text-brand-navy">{closedTotal}</span></span>
                    <span>Completion: <span className="font-semibold text-brand-navy">{completionRate}%</span></span>
                  </div>
                </div>
              </Card>
              <Card className="relative overflow-hidden bg-white shadow-none">
                <div className="absolute inset-0 bg-gradient-to-br from-brand-red/15 to-white" />
                <div className="relative space-y-3 text-brand-navy">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-brand-red p-3 text-white shadow-lg shadow-brand-red/30">
                      <CalendarClock size={22} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-xs uppercase text-slate-500">Urgent &lt;30 Days</p>
                      <p className="text-2xl font-semibold">{urgentCount}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    of total: <span className="font-semibold text-brand-navy">{urgentShare}%</span>
                  </div>
                </div>
              </Card>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="relative">
                {directorateLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <DirectorateBar
                  data={directorateData}
                  onSelectDirectorate={openDirectorateDetails}
                  filtersSlot={
                    <ChartInlineFilters
                      value={directorateFilters}
                      onChange={setDirectorateFilters}
                      directorateOptions={directorateOptions}
                      showDirectorate={false}
                      showStatus={false}
                      showDates
                    />
                  }
                />
                {directorateError && <div className="mt-2 text-sm text-red-600">{directorateError}</div>}
              </div>
              <div className="relative">
                {donutLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <AgingDonut
                  data={donutData}
                  onSelectBucket={openAgingBucketDetails}
                  filtersSlot={
                    <ChartInlineFilters
                      value={donutFilters}
                      onChange={setDonutFilters}
                      directorateOptions={directorateOptions}
                      showDirectorate
                      showStatus
                      showDates
                    />
                  }
                />
                {donutError && <div className="mt-2 text-sm text-red-600">{donutError}</div>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4">
              <div className="relative">
                {picLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <PicWorkloadChart
                  data={picWorkloadData}
                  onSelectPic={openPicDetails}
                  filtersSlot={
                    <ChartInlineFilters
                      value={picFilters}
                      onChange={setPicFilters}
                      directorateOptions={directorateOptions}
                      showDirectorate
                      showStatus
                      showDates
                    />
                  }
                />
                {picError && <div className="mt-2 text-sm text-red-600">{picError}</div>}
              </div>
            </div>
            <div className="relative">
              {rootLoading && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                </div>
              )}
              <RootCauseBreakdown
                data={rootCauseData}
                filtersSlot={
                  <ChartInlineFilters
                    value={rootCauseFilters}
                    onChange={setRootCauseFilters}
                    directorateOptions={directorateOptions}
                    showDirectorate
                    showStatus
                    showDates
                  />
                }
              />
              {rootError && <div className="mt-2 text-sm text-red-600">{rootError}</div>}
            </div>
          </div>
        </div>
      </section>

      {directorateDetailOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <button
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setDirectorateDetailOpen(false)}
            aria-label="Close"
          />
          <div className="relative w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Directorate Drill-down</p>
                <h3 className="mt-1 text-lg font-semibold text-brand-navy">
                  {formatDirectorateLabel(directorateDetail?.directorate || '') || 'Directorate Details'}
                </h3>
                {directorateDetail?.open_findings != null && (
                  <p className="mt-1 text-sm text-slate-500">Open findings: <span className="font-semibold text-brand-navy">{directorateDetail.open_findings}</span></p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500">Filter remaining days:</span>
                  <button
                    type="button"
                    onClick={() => applyDirectorateBucketFilter('all')}
                    className={`rounded-full px-3 py-1 font-medium transition ${directorateBucketFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDirectorateBucketFilter('lt30')}
                    className={`rounded-full px-3 py-1 font-medium transition ${directorateBucketFilter === 'lt30' ? 'bg-brand-red text-white' : 'bg-brand-red/10 text-brand-red hover:bg-brand-red/15'}`}
                  >
                    &lt;30
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDirectorateBucketFilter('30-60')}
                    className={`rounded-full px-3 py-1 font-medium transition ${directorateBucketFilter === '30-60' ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-800 hover:bg-amber-200'}`}
                  >
                    30–60
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDirectorateBucketFilter('gt60')}
                    className={`rounded-full px-3 py-1 font-medium transition ${directorateBucketFilter === 'gt60' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'}`}
                  >
                    &gt;60
                  </button>
                </div>
              </div>
              <Button variant="secondary" onClick={() => setDirectorateDetailOpen(false)}>Close</Button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto px-6 py-5">
              {directorateDetailLoading && (
                <div className="rounded-2xl bg-slate-50 p-6 text-sm text-slate-600">Loading details…</div>
              )}
              {directorateDetailError && (
                <div className="rounded-2xl bg-red-50 p-6 text-sm text-red-700">{directorateDetailError}</div>
              )}

              {!!directorateDetail && !directorateDetailLoading && !directorateDetailError && (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <Card className="bg-white shadow-none">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-brand-navy">PIC involved</h4>
                        <p className="text-xs text-slate-500">Sorted by open findings</p>
                      </div>
                      <div className="space-y-2">
                        {(directorateDetail.pics || []).slice(0, 30).map((pic) => (
                          <div key={pic.pic} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-brand-navy">{pic.pic}</p>
                              <p className="text-xs text-slate-500">Avg: {pic.avg_aging}d · Max: {pic.max_aging}d</p>
                            </div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="rounded-full bg-brand-navy/10 px-2 py-0.5 text-brand-navy">Open {pic.open_findings}</span>
                              {pic.high_risk_open > 0 && (
                                <span className="rounded-full bg-brand-red/10 px-2 py-0.5 text-brand-red">HR {pic.high_risk_open}</span>
                              )}
                            </div>
                          </div>
                        ))}
                        {(directorateDetail.pics || []).length > 30 && (
                          <p className="text-xs text-slate-500">Showing top 30 PICs.</p>
                        )}
                      </div>
                    </div>
                  </Card>

                  <Card className="bg-white shadow-none">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-brand-navy">Open findings</h4>
                        <p className="text-xs text-slate-500">Sorted by aging desc</p>
                      </div>
                      <div className="space-y-2">
                        {(directorateDetail.findings || []).slice(0, 25).map((f) => (
                          <div key={f.finding_code} className="rounded-xl border border-slate-100 bg-white p-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-brand-navy">{f.finding_code}</p>
                                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{f.issue_title || '-'}</p>
                                <p className="mt-2 text-xs text-slate-500">PIC: {(f.pics || []).join(', ') || 'Unassigned'}</p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-sm font-semibold text-brand-navy">{f.aging_days}d</p>
                                {typeof f.remaining_days === 'number' && (
                                  <p
                                    className={`mt-1 text-xs font-medium ${f.remaining_days < 0 ? 'text-brand-red' : f.remaining_days <= 30 ? 'text-brand-red' : f.remaining_days <= 60 ? 'text-amber-700' : 'text-emerald-700'}`}
                                  >
                                    {f.remaining_days < 0 ? `Overdue ${Math.abs(f.remaining_days)}d` : `${f.remaining_days}d left`}
                                  </p>
                                )}
                                {f.risk_level && (
                                  <p className={`mt-1 text-xs font-medium ${f.risk_level === 'High' ? 'text-brand-red' : 'text-slate-500'}`}>{f.risk_level}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                        {(directorateDetail.findings || []).length > 25 && (
                          <p className="text-xs text-slate-500">Showing 25 oldest findings.</p>
                        )}
                      </div>
                    </div>
                  </Card>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {picDetailOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <button
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setPicDetailOpen(false)}
            aria-label="Close"
          />
          <div className="relative w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">PIC Drill-down</p>
                <h3 className="mt-1 truncate text-lg font-semibold text-brand-navy">{picDetail?.pic || 'PIC Details'}</h3>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 rounded-full bg-brand-red/10 px-3 py-1 font-medium text-brand-red">
                    <span className="h-2 w-2 rounded-full bg-brand-red" /> Open {picDetail?.open ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-brand-navy/10 px-3 py-1 font-medium text-brand-navy">
                    <span className="h-2 w-2 rounded-full bg-brand-navy" /> Closed {picDetail?.closed ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
                    Total {picDetail?.total ?? 0}
                  </span>
                  {picDetail?.nearest_deadline ? (
                    <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-800">
                      Nearest due {String(picDetail.nearest_deadline).split('T')[0]}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button variant="secondary" onClick={() => setPicDetailOpen(false)}>Close</Button>
              </div>
            </div>

            <div className="max-h-[72vh] overflow-y-auto px-6 py-5">
              {picDetailLoading && (
                <div className="rounded-2xl bg-slate-50 p-6 text-sm text-slate-600">Loading PIC details…</div>
              )}
              {picDetailError && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{picDetailError}</div>
              )}

              {!picDetailLoading && !picDetailError && (
                <div className="overflow-hidden rounded-2xl border border-slate-100">
                  <div className="sticky top-0 z-10 hidden grid-cols-12 bg-slate-50/95 px-4 py-3 text-xs font-semibold text-slate-600 backdrop-blur md:grid">
                    <div className="col-span-2">Finding</div>
                    <div className="col-span-4">Directorate</div>
                    <div className="col-span-3">Issue</div>
                    <div className="col-span-1">Risk</div>
                    <div className="col-span-1">PIC</div>
                    <div className="col-span-1 text-right">Deadline</div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(picDetail?.items || []).map((item, idx) => {
                      const deadline = item.deadline_date ? String(item.deadline_date).split('T')[0] : '-';
                      const risk = (item.risk_level || '-').toString();
                      const riskClass = risk === 'High'
                        ? 'bg-brand-red/10 text-brand-red'
                        : risk === 'Medium'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700';
                      const statusClass = item.pic_status === 'Closed'
                        ? 'bg-slate-100 text-slate-700'
                        : 'bg-emerald-100 text-emerald-800';

                      return (
                        <div
                          key={`${item.finding_code}-${item.deadline_date ?? ''}-${item.pic_status}`}
                          className={`px-4 py-3 text-sm ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'} hover:bg-sky-50/60`}
                        >
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-12 md:items-center md:gap-3">
                            <div className="md:col-span-2">
                              <div className="font-semibold text-brand-navy">{item.finding_code}</div>
                            </div>
                            <div className="md:col-span-4">
                              <div className="text-slate-700">{formatDirectorateLabel(item.directorate || '')}</div>
                            </div>
                            <div className="md:col-span-3">
                              <div className="text-slate-700 md:line-clamp-1">{item.issue_title || '-'}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 md:col-span-1">
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${riskClass}`}>{risk}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 md:col-span-1">
                              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass}`}>{item.pic_status}</span>
                            </div>
                            <div className="md:col-span-1 md:text-right">
                              <div className="text-slate-700">{deadline}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {(!picDetail?.items || picDetail.items.length === 0) && (
                      <div className="px-4 py-8 text-sm text-slate-600">No items for this PIC in the selected filters.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {agingDetailOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
          <button
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            onClick={() => setAgingDetailOpen(false)}
            aria-label="Close"
          />
          <div className="relative w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Aging Profile Drill-down</p>
                <h3 className="mt-1 text-lg font-semibold text-brand-navy">{agingDetail?.bucket || 'Bucket Details'}</h3>
                {agingDetail?.total != null && (
                  <p className="mt-1 text-sm text-slate-500">
                    Items in bucket: <span className="font-semibold text-brand-navy">{agingDetail.total}</span>
                    {donutFilters.status ? <span> · Status: <span className="font-semibold text-brand-navy">{donutFilters.status}</span></span> : null}
                    {donutFilters.directorate ? <span> · Directorate: <span className="font-semibold text-brand-navy">{formatDirectorateLabel(donutFilters.directorate)}</span></span> : null}
                  </p>
                )}
              </div>
              <Button variant="secondary" onClick={() => setAgingDetailOpen(false)}>Close</Button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto px-6 py-5">
              {agingDetailLoading && (
                <div className="rounded-2xl bg-slate-50 p-6 text-sm text-slate-600">Loading details…</div>
              )}
              {agingDetailError && (
                <div className="rounded-2xl bg-red-50 p-6 text-sm text-red-700">{agingDetailError}</div>
              )}

              {!!agingDetail && !agingDetailLoading && !agingDetailError && (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-slate-100 bg-white">
                    <div className="grid grid-cols-12 gap-2 border-b border-slate-100 px-4 py-3 text-xs font-semibold text-slate-500">
                      <div className="col-span-2">Finding</div>
                      <div className="col-span-3">Directorate</div>
                      <div className="col-span-4">Title</div>
                      <div className="col-span-1 text-right">Remain</div>
                      <div className="col-span-1 text-right">Aging</div>
                      <div className="col-span-1">Status</div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(agingDetail.items || []).map((it) => (
                        <div key={it.finding_code} className="grid grid-cols-12 gap-2 px-4 py-3 text-sm">
                          <div className="col-span-2 font-semibold text-brand-navy">{it.finding_code}</div>
                          <div className="col-span-3 text-slate-700">{formatDirectorateLabel(it.directorate || '') || '-'}</div>
                          <div className="col-span-4 text-slate-600">
                            <div className="line-clamp-2">{it.issue_title || '-'}</div>
                            <div className="mt-1 text-xs text-slate-500">PIC: {it.pic_name || (Array.isArray(it.pic_details) ? it.pic_details.map((d: any) => d?.name).filter(Boolean).join(', ') : '-') || '-'}</div>
                          </div>
                          <div className="col-span-1 text-right font-semibold text-brand-navy">{(it.remaining_days ?? '-') as any}</div>
                          <div className="col-span-1 text-right text-slate-700">{it.aging_days ?? '-'}</div>
                          <div className="col-span-1 text-slate-700">{it.status || '-'}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {agingDetail.total > (agingDetail.items?.length || 0) && (
                    <p className="text-xs text-slate-500">Showing first {agingDetail.items?.length || 0} items (limit {agingDetail.limit}).</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
