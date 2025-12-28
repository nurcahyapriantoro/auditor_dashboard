"use client";
import { useEffect, useMemo, useState } from 'react';
import { AgingDonut, DirectorateBar, RiskDeadlineScatter, PicWorkloadChart, TrendsAreaChart, RootCauseBreakdown } from "./Charts";
import Card from "./ui/Card";
import Button from "./ui/Button";
import { exportDashboardToExcel } from "../lib/exportDashboard";
import { Flame, FileText, ClipboardList, CalendarClock } from "lucide-react";

type DashboardStats = {
  total_findings: number;
  completion_rate: number;
  critical_overdue: number;
  high_risk_open: number;
  last_updated_at?: string | null;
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

type TrendDatum = {
  period: string;
  opened: number;
  closed: number;
};

type RootCauseSectionData = {
  title: string;
  items: { label: string; value: number }[];
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export default function DashboardInteractive() {
  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [donutData, setDonutData] = useState<{name:string; value:number}[]>([]);
  const [directorateData, setDirectorateData] = useState<DirectoratePerformanceDatum[]>([]);
  const [riskDeadlineData, setRiskDeadlineData] = useState<RiskScatterPoint[]>([]);
  const [picWorkloadData, setPicWorkloadData] = useState<PicWorkloadDatum[]>([]);
  const [trendData, setTrendData] = useState<TrendDatum[]>([]);
  const [rootCauseData, setRootCauseData] = useState<RootCauseSectionData[]>([]);
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [directorate, setDirectorate] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState(false);

  const completionRate = useMemo(() => {
    const rate = Number(stats?.completion_rate ?? 0);
    if (!Number.isFinite(rate)) return 0;
    return Math.round(rate * 10) / 10;
  }, [stats?.completion_rate]);

  const closedTotal = useMemo(() => {
    if (directorateData.length) {
      return directorateData.reduce((acc, item) => acc + (item.closed ?? 0), 0);
    }
    const total = stats?.total_findings ?? 0;
    return Math.max(0, Math.round((completionRate / 100) * total));
  }, [directorateData, stats?.total_findings, completionRate]);

  const openTotal = useMemo(() => {
    if (directorateData.length) {
      return directorateData.reduce((acc, item) => acc + (item.open ?? 0), 0);
    }
    const total = stats?.total_findings ?? 0;
    return Math.max(total - closedTotal, 0);
  }, [directorateData, stats?.total_findings, closedTotal]);

  const dueSoonCount = useMemo(() => {
    return riskDeadlineData.filter((item) => item.status !== 'Closed' && item.days_remaining >= 0 && item.days_remaining <= 30).length;
  }, [riskDeadlineData]);

  const overdueCount = useMemo(() => {
    const bucket = donutData.find((entry) => entry.name.toLowerCase().includes('>60'));
    return bucket?.value ?? 0;
  }, [donutData]);

  const overdueShare = useMemo(() => {
    const total = donutData.reduce((acc, item) => acc + (item.value ?? 0), 0);
    if (!total) return 0;
    return Math.min(100, Math.round((overdueCount / total) * 100));
  }, [donutData, overdueCount]);

  const highRiskShare = useMemo(() => {
    if (!openTotal) return 0;
    return Math.min(100, Math.round(((stats?.high_risk_open ?? 0) / openTotal) * 100));
  }, [openTotal, stats?.high_risk_open]);

  const donutTotal = useMemo(() => donutData.reduce((acc, item) => acc + (item.value ?? 0), 0), [donutData]);

  const directorateOptions = useMemo(() => {
    const unique = new Set<string>();
    directorateData.forEach((item) => {
      if (item?.name) unique.add(item.name);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [directorateData]);

  const isFiltering = Boolean(startDate || endDate || status || directorate);
  const headlineTotal = isFiltering && donutTotal ? donutTotal : stats.total_findings;

  const loadStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/stats`);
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

  const loadMetrics = async (overrides?: Partial<{ startDate: string; endDate: string; status: string; directorate: string }>) => {
    setLoading(true);
    setError(null);
    const currentFilters = {
      startDate,
      endDate,
      status,
      directorate,
      ...overrides,
    };
    if (currentFilters.startDate && currentFilters.endDate && currentFilters.startDate > currentFilters.endDate) {
      setError('Start date cannot be after end date.');
      setLoading(false);
      return;
    }
    const params = new URLSearchParams();
    if (currentFilters.startDate) params.set('start_date', currentFilters.startDate);
    if (currentFilters.endDate) params.set('end_date', currentFilters.endDate);
    if (currentFilters.status) params.set('status_filter', currentFilters.status);
    if (currentFilters.directorate) params.set('directorate_filter', currentFilters.directorate);
    try {
      const res = await fetch(`${API_BASE}/api/v1/metrics?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail || 'Failed to load metrics');
      const donut = Object.entries(json.aging_buckets || {}).map(([name, value]: any) => ({ name, value }));
      setDonutData(donut);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const [directorateRes, riskRes, picRes, trendRes, rootRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/analytics/directorate-performance`),
        fetch(`${API_BASE}/api/v1/analytics/risk-deadline`),
        fetch(`${API_BASE}/api/v1/analytics/pic-workload`),
        fetch(`${API_BASE}/api/v1/analytics/trends`),
        fetch(`${API_BASE}/api/v1/analytics/root-causes`),
      ]);

      if (!directorateRes.ok) throw new Error('Failed to load directorate performance');
      if (!riskRes.ok) throw new Error('Failed to load risk vs deadline');
      if (!picRes.ok) throw new Error('Failed to load PIC workload');
      if (!trendRes.ok) throw new Error('Failed to load trends');
      if (!rootRes.ok) throw new Error('Failed to load root causes');

      const [directorateJson, riskJson, picJson, trendJson, rootJson] = await Promise.all([
        directorateRes.json(),
        riskRes.json(),
        picRes.json(),
        trendRes.json(),
        rootRes.json(),
      ]);

      const mappedDirectorates: DirectoratePerformanceDatum[] = Array.isArray(directorateJson)
        ? directorateJson.map((item: any) => ({
            name: item.directorate || 'Unassigned',
            value: Math.round(item.avg_aging ?? 0),
            open: item.open ?? 0,
            closed: item.closed ?? 0,
            total: item.total ?? ((item.open ?? 0) + (item.closed ?? 0)),
            highRiskOpen: item.high_risk_open ?? 0,
          }))
        : [];
      setDirectorateData(mappedDirectorates);

      const mappedRisk: RiskScatterPoint[] = Array.isArray(riskJson)
        ? riskJson.map((item: any) => ({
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
      setRiskDeadlineData(mappedRisk);

      const mappedPic: PicWorkloadDatum[] = Array.isArray(picJson)
        ? picJson.map((item: any) => ({
            pic: item.pic || 'Unassigned',
            open: item.open ?? 0,
            closed: item.closed ?? 0,
            total: item.total ?? ((item.open ?? 0) + (item.closed ?? 0)),
            nearest_deadline: item.nearest_deadline ?? null,
          }))
        : [];
      setPicWorkloadData(mappedPic);

      const mappedTrends: TrendDatum[] = Array.isArray(trendJson)
        ? trendJson.map((item: any) => ({
            period: item.period,
            opened: item.opened ?? 0,
            closed: item.closed ?? 0,
          }))
        : [];
      setTrendData(mappedTrends);

      const toSection = (title: string, items: any[], key: string): RootCauseSectionData => ({
        title,
        items: (items || [])
          .map((entry) => ({ label: entry[key] || 'Unspecified', value: entry.total ?? 0 }))
          .filter((entry) => entry.value > 0),
      });

      const sections: RootCauseSectionData[] = rootJson
        ? [
            toSection('Origins', rootJson.by_origin || [], 'origin'),
            toSection('Issue Categories', rootJson.by_issue_category || [], 'issue_category'),
            toSection('Recommendation Categories', rootJson.by_recommendation_category || [], 'recommendation_category'),
          ].filter((section) => section.items.length > 0)
        : [];
      setRootCauseData(sections);
    } catch (e: any) {
      setAnalyticsError(e?.message || 'Failed to load analytics');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
    loadMetrics();
    loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      exportDashboardToExcel({
        stats,
        filters: { startDate, endDate, status, directorate },
        donutData,
        directorateData,
        riskDeadlineData,
        picWorkloadData,
        trendData,
        rootCauseData,
        overview: {
          openTotal,
          closedTotal,
          dueSoonCount,
          overdueCount,
          overdueShare,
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
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-brand-navy/70">
                <span className={`flex items-center gap-2 rounded-full px-3 py-1 ${isFiltering ? 'bg-brand-red/10 text-brand-red' : 'bg-emerald-100 text-emerald-700'}`}>
                  <span className={`h-2 w-2 rounded-full ${isFiltering ? 'bg-brand-red animate-pulse' : 'bg-emerald-500'}`} />
                  {isFiltering ? 'Filters active' : 'Showing full dataset'}
                </span>
                <span>Fine-tune the analysis with the filters below:</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                <input type="date" className="w-full rounded-xl border border-brand-navy/10 px-3 py-2 text-sm text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/40" value={startDate} onChange={(e) => setStartDate(e.target.value)} placeholder="Start Date" />
                <input type="date" className="w-full rounded-xl border border-brand-navy/10 px-3 py-2 text-sm text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/40" value={endDate} onChange={(e) => setEndDate(e.target.value)} placeholder="End Date" />
                <select className="w-full rounded-xl border border-brand-navy/10 px-3 py-2 text-sm text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/40" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All Statuses</option>
                  <option value="Open">Open</option>
                  <option value="Closed">Closed</option>
                </select>
                <input className="w-full rounded-xl border border-brand-navy/10 px-3 py-2 text-sm text-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/40" placeholder="Directorate" list="dashboard-directorate-options" value={directorate} onChange={(e) => setDirectorate(e.target.value)} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => { loadMetrics(); loadAnalytics(); }}>Apply</Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                    setStatus("");
                    setDirectorate("");
                    loadStats();
                    loadMetrics({ startDate: "", endDate: "", status: "", directorate: "" });
                    setError(null);
                    loadAnalytics();
                  }}
                >
                  Reset
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleExport}
                  disabled={exporting}
                >
                  {exporting ? "Exporting..." : "Export Excel"}
                </Button>
                {error && <div className="text-sm text-red-600">{error}</div>}
                {analyticsError && <div className="text-sm text-red-600">{analyticsError}</div>}
              </div>
              {directorateOptions.length > 0 && (
                <datalist id="dashboard-directorate-options">
                  {directorateOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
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
                    {isFiltering ? (
                      <span>Showing filtered snapshot</span>
                    ) : (
                      <>
                        <span>Closed: <span className="font-semibold text-brand-navy">{closedTotal}</span></span>
                        <span>Completion: <span className="font-semibold text-brand-navy">{completionRate}%</span></span>
                      </>
                    )}
                  </div>
                </div>
              </Card>
              <Card className="relative overflow-hidden bg-white shadow-none">
                <div className="absolute inset-0 bg-gradient-to-br from-sky-100/50 to-white" />
                <div className="relative space-y-3 text-brand-navy">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-sky-500 p-3 text-white shadow-lg shadow-sky-500/30">
                      <ClipboardList size={22} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-xs uppercase text-slate-500">Active Findings</p>
                      <p className="text-2xl font-semibold">{openTotal}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    Global due ≤30 days: <span className="font-semibold text-brand-navy">{dueSoonCount}</span>
                  </div>
                </div>
              </Card>
              <Card className="relative overflow-hidden bg-white shadow-none">
                <div className="absolute inset-0 bg-gradient-to-br from-amber-100/40 to-white" />
                <div className="relative space-y-3 text-brand-navy">
                  <div className="flex items-center gap-3">
                    <div className="rounded-2xl bg-amber-500 p-3 text-white shadow-lg shadow-amber-500/30">
                      <Flame size={22} strokeWidth={1.75} />
                    </div>
                    <div>
                      <p className="text-xs uppercase text-slate-500">High Risk Open</p>
                      <p className="text-2xl font-semibold">{stats.high_risk_open}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    of active: <span className="font-semibold text-brand-navy">{highRiskShare}%</span>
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
                      <p className="text-xs uppercase text-slate-500">Overdue &gt;60 Days</p>
                      <p className="text-2xl font-semibold">{overdueCount}</p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    of total: <span className="font-semibold text-brand-navy">{overdueShare}%</span>
                  </div>
                </div>
              </Card>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="relative">
                {analyticsLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <DirectorateBar data={directorateData} />
              </div>
              <div className="relative">
                {loading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <AgingDonut data={donutData} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4">
              <div className="relative">
                {analyticsLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <RiskDeadlineScatter data={riskDeadlineData} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="relative">
                {analyticsLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <PicWorkloadChart data={picWorkloadData} />
              </div>
              <div className="relative">
                {analyticsLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                  </div>
                )}
                <TrendsAreaChart data={trendData} />
              </div>
            </div>
            <div className="relative">
              {analyticsLoading && (
                <div className="pointer-events-none absolute inset-0 z-10">
                  <div className="h-full w-full animate-pulse rounded-2xl bg-gradient-to-br from-slate-100/80 to-slate-200/60" />
                </div>
              )}
              <RootCauseBreakdown data={rootCauseData} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
