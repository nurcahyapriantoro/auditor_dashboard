"use client";
import FindingsTable from "../../components/FindingsTable";
import HeaderBar from "../../components/Header";
import AuthGate from "../../components/AuthGate";
import { useEffect, useMemo, useState } from "react";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import { ChevronDown, ChevronUp } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

interface FilterOptions {
  directorates: string[];
  statuses: string[];
  risk_levels: string[];
  origins: string[];
  companies: string[];
  assignment_names: string[];
  assignment_periods: string[];
  functions: string[];
  pics: string[];
}

const emptyFilters: FilterOptions = {
  directorates: [],
  statuses: [],
  risk_levels: [],
  origins: [],
  companies: [],
  assignment_names: [],
  assignment_periods: [],
  functions: [],
  pics: [],
};

export default function FindingsPage() {
  const [search, setSearch] = useState("");
  const [directorate, setDirectorate] = useState("");
  const [status, setStatus] = useState("");
  const [riskLevel, setRiskLevel] = useState("");
  const [origin, setOrigin] = useState("");
  const [company, setCompany] = useState("");
  const [assignmentName, setAssignmentName] = useState("");
  const [assignmentPeriod, setAssignmentPeriod] = useState("");
  const [functionName, setFunctionName] = useState("");
  const [pic, setPic] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<FilterOptions>(emptyFilters);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    const loadFilters = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/findings/filter-options`, { credentials: 'include' });
        if (!res.ok) {
          throw new Error("Failed to load filter options");
        }
        const data = await res.json();
        setOptions({ ...emptyFilters, ...data });
      } catch (err) {
        console.error(err);
      }
    };
    loadFilters();
  }, []);

  const statusOptions = useMemo(() => {
    if (options.statuses.length) {
      return options.statuses;
    }
    return ["Open", "Closed"];
  }, [options.statuses]);

  const activeAdvancedCount = useMemo(() => {
    return [company, origin, assignmentName, assignmentPeriod, functionName, pic].filter((value) => value && value.trim().length).length;
  }, [company, origin, assignmentName, assignmentPeriod, functionName, pic]);

  const formattedDateRange = useMemo(() => {
    if (startDate && endDate) {
      return `${startDate} → ${endDate}`;
    }
    if (startDate) {
      return `From ${startDate}`;
    }
    if (endDate) {
      return `Until ${endDate}`;
    }
    return "";
  }, [startDate, endDate]);

  const hasAdvancedFilters = Boolean(
    directorate ||
    status ||
    riskLevel ||
    origin ||
    company ||
    assignmentName ||
    assignmentPeriod ||
    functionName ||
    pic ||
    startDate ||
    endDate
  );

  const summaryItems = useMemo(
    () => [
      { label: "Search Keyword Issue Title", value: search || "All issue titles", isAdvanced: false, isVisible: true },
      { label: "Directorate", value: directorate, isAdvanced: true, isVisible: Boolean(directorate) },
      { label: "Status", value: status, isAdvanced: true, isVisible: Boolean(status) },
      { label: "Risk Level", value: riskLevel, isAdvanced: true, isVisible: Boolean(riskLevel) },
      { label: "Company", value: company, isAdvanced: true, isVisible: Boolean(company) },
      { label: "Origin", value: origin, isAdvanced: true, isVisible: Boolean(origin) },
      { label: "Assignment", value: assignmentName, isAdvanced: true, isVisible: Boolean(assignmentName) },
      { label: "Period", value: assignmentPeriod, isAdvanced: true, isVisible: Boolean(assignmentPeriod) },
      { label: "Function", value: functionName, isAdvanced: true, isVisible: Boolean(functionName) },
      { label: "PIC", value: pic, isAdvanced: true, isVisible: Boolean(pic) },
      { label: "Date Range", value: formattedDateRange, isAdvanced: true, isVisible: Boolean(formattedDateRange) },
    ],
    [assignmentName, assignmentPeriod, company, directorate, formattedDateRange, functionName, origin, pic, riskLevel, search, status]
  );

  return (
    <div className="space-y-6">
      <AuthGate />
      <HeaderBar />
      <div className="wide-container px-4 md:px-6 space-y-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <Card className="p-6 space-y-4 animate-slide-in">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs uppercase tracking-[0.35em] text-brand-navy/70 font-semibold">Findings Filter</p>
                <h3 className="text-xl font-semibold text-brand-navy">Refine Findings</h3>
                <p className="text-sm text-slate-500">Adjust the dataset by keyword, directorate, status, and date range.</p>
              </div>
              <div className="hidden md:flex items-center gap-2 text-sm text-brand-navy/70 bg-brand-gray px-3 py-1 rounded-full">
                <span className="h-2 w-2 rounded-full bg-brand-red animate-pulse" />
                Filters update automatically
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <input
                className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                placeholder="Search Keyword Issue Title"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => {
                    if (startDate && endDate && startDate > endDate) {
                      setError('Start date cannot be after end date.');
                      return;
                    }
                    setError(null);
                  }}
                >
                  Apply
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch("");
                    setDirectorate("");
                    setStatus("");
                    setRiskLevel("");
                    setOrigin("");
                    setCompany("");
                    setAssignmentName("");
                    setAssignmentPeriod("");
                    setFunctionName("");
                    setPic("");
                    setStartDate("");
                    setEndDate("");
                    setError(null);
                  }}
                >
                  Reset
                </Button>
                {error && <span className="text-sm text-red-600">{error}</span>}
              </div>
              <Button
                type="button"
                variant="ghost"
                className="flex items-center gap-2 text-brand-navy"
                onClick={() => setShowAdvanced((prev) => !prev)}
              >
                {showAdvanced ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                Advanced filters
                {activeAdvancedCount > 0 && (
                  <span className="inline-flex h-5 min-w-[1.5rem] items-center justify-center rounded-full bg-brand-navy/10 px-2 text-xs font-semibold text-brand-navy">
                    {activeAdvancedCount}
                  </span>
                )}
              </Button>
            </div>
            {showAdvanced && (
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-brand-navy/10 bg-white/60 p-4 md:grid-cols-2 xl:grid-cols-3">
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={directorate}
                  onChange={(e) => setDirectorate(e.target.value)}
                >
                  <option value="">All Directorates</option>
                  {options.directorates.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All Status</option>
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={riskLevel}
                  onChange={(e) => setRiskLevel(e.target.value)}
                >
                  <option value="">All Risk Levels</option>
                  {options.risk_levels.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                >
                  <option value="">All Companies</option>
                  {options.companies.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                >
                  <option value="">All Origins</option>
                  {options.origins.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={assignmentName}
                  onChange={(e) => setAssignmentName(e.target.value)}
                >
                  <option value="">All Assignments</option>
                  {options.assignment_names.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={assignmentPeriod}
                  onChange={(e) => setAssignmentPeriod(e.target.value)}
                >
                  <option value="">All Periods</option>
                  {options.assignment_periods.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={functionName}
                  onChange={(e) => setFunctionName(e.target.value)}
                >
                  <option value="">All Functions</option>
                  {options.functions.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
                <div className="xl:col-span-3">
                  <input
                    className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                    placeholder="Filter by PIC"
                    value={pic}
                    list="pic-options"
                    onChange={(e) => setPic(e.target.value)}
                  />
                  <datalist id="pic-options">
                    {options.pics.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <input
                  type="date"
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
                <input
                  type="date"
                  className="border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-navy/40"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            )}
          </Card>
          {hasAdvancedFilters ? (
            <Card className="p-6 space-y-4 bg-gradient-to-br from-white via-brand-gray/60 to-white animate-slide-in">
              <h3 className="text-lg font-semibold text-brand-navy">Quick Summary</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                {summaryItems
                  .filter((item) => !item.isAdvanced || item.isVisible)
                  .map((item) => (
                    <div key={item.label} className="rounded-xl border border-brand-navy/10 px-4 py-3 bg-white/70 backdrop-blur-sm shadow-soft">
                      <p className="text-xs uppercase tracking-wide text-brand-navy/70">{item.label}</p>
                      <p className="text-brand-navy font-semibold truncate">{item.value}</p>
                    </div>
                  ))}
              </div>
              <p className="text-xs text-slate-500">Combine filters to surface priority or overdue findings within each directorate.</p>
            </Card>
          ) : (
            <Card className="p-6 space-y-2 bg-gradient-to-br from-white via-brand-gray/60 to-white animate-slide-in">
              <h3 className="text-lg font-semibold text-brand-navy">Search Keyword Issue Title</h3>
              <p className="text-sm text-brand-navy/80">{search ? `Matching "${search}"` : "No issue title filter applied."}</p>
              <p className="text-xs text-slate-500">Open advanced filters to see a breakdown of the selected criteria.</p>
            </Card>
          )}
        </div>
        <FindingsTable
          apiBase={API_BASE}
          search={search}
          directorate={directorate}
          status={status}
            riskLevel={riskLevel}
            origin={origin}
            company={company}
            assignmentName={assignmentName}
            assignmentPeriod={assignmentPeriod}
            functionName={functionName}
            pic={pic}
          startDate={startDate}
          endDate={endDate}
        />
      </div>
    </div>
  );
}
