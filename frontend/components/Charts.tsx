"use client";
import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LabelList,
  CartesianGrid,
  ScatterChart,
  Scatter,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import Card from "./ui/Card";
import { formatDirectorateLabel } from "../lib/directorate";

type DirectorateDatum = {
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

type RiskPoint = {
  finding_code: string;
  directorate: string;
  risk_level: "Low" | "Medium" | "High";
  status: string;
  finding_date?: string | null;
  deadline_date?: string | null;
  aging_days: number;
  days_remaining: number;
};

type PicSummary = {
  pic: string;
  open: number;
  closed: number;
  total: number;
  nearest_deadline?: string | null;
};

type TrendPoint = {
  period: string;
  opened: number;
  closed: number;
};

type RootCauseSection = {
  title: string;
  items: { label: string; value: number }[];
};

export function AgingDonut({
  data,
  onSelectBucket,
  filtersSlot,
}: {
  data: { name: string; value: number }[];
  onSelectBucket?: (bucketName: string) => void;
  filtersSlot?: ReactNode;
}) {
  const COLORS = ['#E31E25', '#FACC15', '#16A34A'];
  const total = data.reduce((acc, curr) => acc + curr.value, 0);
  const urgent = data.find((entry) => entry.name.toLowerCase().includes('<30'))?.value ?? 0;
  const urgentShare = total ? Math.round((urgent / total) * 100) : 0;

  if (total === 0) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">No Audit Data Yet</h3>
          <p className="text-sm text-brand-navy/60">Upload findings to unlock the aging profile visualization.</p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="relative overflow-hidden !p-0">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-brand-gray to-white" />
      <div className="relative flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Composition</p>
          <h3 className="text-lg font-semibold text-brand-navy">Aging Profile</h3>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-red/10 px-3 py-1 text-xs font-medium text-brand-red">
            <span className="h-2 w-2 rounded-full bg-brand-red animate-pulse" />
            &lt;30 Days: {urgent} ({urgentShare}%)
          </span>
          {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
        </div>
      </div>
      <div className="relative h-64 px-2 pb-4">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={70}
              outerRadius={100}
              paddingAngle={4}
              cornerRadius={6}
              stroke="none"
              isAnimationActive
              animationDuration={600}
              onClick={(entry: any) => {
                const name = entry?.name ?? entry?.payload?.name;
                if (typeof name === 'string' && onSelectBucket) onSelectBucket(name);
              }}
              style={{ cursor: onSelectBucket ? 'pointer' : 'default' }}
            >
              {data.map((entry, idx) => (
                <Cell key={`cell-${idx}`} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: any, name: any) => [`${value}`, name]}
              contentStyle={{ backgroundColor: '#0A2A66', borderRadius: 12, border: 'none', color: '#fff', boxShadow: '0 10px 30px rgba(10,42,102,0.25)' }}
              itemStyle={{ color: '#fff' }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-brand-navy">
          <span className="text-4xl font-semibold">{total}</span>
        </div>
      </div>
      <div className="relative px-6 pb-6">
        <p className="text-xs uppercase tracking-[0.25em] text-brand-navy/60">Total Findings</p>
        <ul className="mt-4 space-y-2 text-sm text-brand-navy">
          {data.map((entry, idx) => {
            const percent = total ? Math.round((entry.value / total) * 100) : 0;
            return (
              <li
                key={entry.name}
                className="flex items-center justify-between rounded-lg bg-brand-navy/5 px-3 py-2"
                onClick={() => onSelectBucket?.(entry.name)}
                style={{ cursor: onSelectBucket ? 'pointer' : 'default' }}
              >
                <span className="flex items-center gap-3">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                  />
                  {entry.name}
                </span>
                <div className="flex items-baseline gap-2 font-semibold text-brand-navy/80">
                  <span>{entry.value}</span>
                  <span className="text-xs font-medium text-brand-navy/60">({percent}%)</span>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

export function DirectorateBar({
  data,
  onSelectDirectorate,
  filtersSlot,
}: {
  data: DirectorateDatum[];
  onSelectDirectorate?: (directorateName: string) => void;
  filtersSlot?: ReactNode;
}) {
  const COLOR_POOL = ['#0B3B8C', '#2563EB', '#DB2777', '#16A34A', '#F97316', '#F59E0B', '#14B8A6', '#6366F1', '#EC4899', '#22D3EE', '#84CC16', '#9333EA'];
  const sorted = [...data].sort((a, b) => (b.open ?? b.value ?? 0) - (a.open ?? a.value ?? 0));
  const hasData = sorted.some((entry) => (entry.open ?? entry.value ?? 0) > 0);
  const enriched = sorted.map((entry) => ({
    ...entry,
    displayName: formatDirectorateLabel(entry.name),
    open_total: (entry.open ?? entry.value ?? 0) as number,
    open_lt_30: entry.openLt30 ?? 0,
    open_30_60: entry.open30to60 ?? 0,
    open_gt_60: entry.openGt60 ?? 0,
  }));

  if (!hasData) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">No Directorate Metrics</h3>
          <p className="text-sm text-brand-navy/60">Once findings are uploaded, performance details will appear here.</p>
        </div>
      </Card>
    );
  }

  const MIN_CHART_HEIGHT = 256;
  const ROW_HEIGHT = 38;
  const chartHeight = Math.max(MIN_CHART_HEIGHT, enriched.length * ROW_HEIGHT + 48);

  const renderBarLabel = (props: any) => {
    const idx = typeof props?.index === 'number' ? props.index : -1;
    const entry = idx >= 0 ? enriched[idx] : undefined;
    const openCount = typeof entry?.open_total === 'number' ? entry.open_total : 0;

    const x = (props?.x ?? 0) + (props?.width ?? 0) + 8;
    const y = (props?.y ?? 0) + (props?.height ?? 0) / 2;
    const text = `Open ${openCount}`;

    return (
      <text
        x={x}
        y={y}
        dy={4}
        fill="#0A2A66"
        fontSize={12}
        textAnchor="start"
      >
        {text}
      </text>
    );
  };

  const renderStackTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload;
    const lt30 = Number(row?.open_lt_30 ?? 0);
    const mid = Number(row?.open_30_60 ?? 0);
    const gt60 = Number(row?.open_gt_60 ?? 0);
    const openTotal = Number(row?.open_total ?? lt30 + mid + gt60);
    return (
      <div className="min-w-[220px] rounded-xl border border-brand-navy/10 bg-brand-navy/95 p-4 text-sm text-white shadow-xl">
        <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-white/60">
          <span>Remaining Days</span>
          <span>Open {openTotal}</span>
        </div>
        <h4 className="mt-2 text-base font-semibold">{typeof label === 'string' ? label : ''}</h4>
        <dl className="mt-3 space-y-1 text-xs text-white/85">
          <div className="flex justify-between"><dt>&lt;30 days</dt><dd>{lt30} open</dd></div>
          <div className="flex justify-between"><dt>30-60 days</dt><dd>{mid} open</dd></div>
          <div className="flex justify-between"><dt>&gt;60 days</dt><dd>{gt60} open</dd></div>
        </dl>
      </div>
    );
  };

  return (
    <Card className="relative overflow-hidden !p-0">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-sky-50 to-white" />
      <div className="relative flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Performance</p>
          <h3 className="text-lg font-semibold text-brand-navy">Directorate Aging &amp; Load</h3>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-2 text-xs font-medium">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3 py-1 text-brand-navy">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#E31E25' }} />
              &lt;30 days
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3 py-1 text-brand-navy">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#FACC15' }} />
              30-60 days
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/60 px-3 py-1 text-brand-navy">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#16A34A' }} />
              &gt;60 days
            </span>
          </div>
          {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
        </div>
      </div>
      <div className="relative max-h-96 overflow-y-auto px-2 pb-4">
        <ResponsiveContainer width="100%" height={chartHeight}>
          <BarChart data={enriched} layout="vertical" barSize={22} barCategoryGap={10} margin={{ top: 10, right: 24, bottom: 30, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fill: '#94A3B8', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: '#CBD5F5' }}
              label={{ value: 'Open Findings (count)', position: 'insideBottomRight', offset: -10, style: { fill: '#0A2A66', fontSize: 12, fontWeight: 600 } }}
            />
            <YAxis
              type="category"
              dataKey="displayName"
              width={170}
              tick={{ fill: '#0F172A', fontSize: 12, fontWeight: 600 }}
              interval={0}
              tickLine={false}
              axisLine={false}
              label={{ value: 'Directorate', angle: -90, position: 'insideLeft', offset: -35, style: { fill: '#0A2A66', fontSize: 12, fontWeight: 600 } }}
            />
            <Tooltip
              content={renderStackTooltip}
              cursor={{ fill: 'rgba(37, 99, 235, 0.08)' }}
              labelFormatter={(label) => (typeof label === 'string' ? label : '')}
            />
            <Bar
              dataKey="open_lt_30"
              stackId="open"
              fill="#E31E25"
              radius={[12, 0, 0, 12]}
              onClick={(payload: any) => {
                const name = payload?.payload?.name;
                if (typeof name === 'string' && onSelectDirectorate) onSelectDirectorate(name);
              }}
              style={{ cursor: onSelectDirectorate ? 'pointer' : 'default' }}
            />
            <Bar
              dataKey="open_30_60"
              stackId="open"
              fill="#FACC15"
              onClick={(payload: any) => {
                const name = payload?.payload?.name;
                if (typeof name === 'string' && onSelectDirectorate) onSelectDirectorate(name);
              }}
              style={{ cursor: onSelectDirectorate ? 'pointer' : 'default' }}
            />
            <Bar
              dataKey="open_gt_60"
              stackId="open"
              fill="#16A34A"
              radius={[0, 12, 12, 0]}
              onClick={(payload: any) => {
                const name = payload?.payload?.name;
                if (typeof name === 'string' && onSelectDirectorate) onSelectDirectorate(name);
              }}
              style={{ cursor: onSelectDirectorate ? 'pointer' : 'default' }}
            >
              <LabelList dataKey="open_total" content={renderBarLabel} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="relative px-6 pb-6">
        <p className="text-xs uppercase tracking-[0.25em] text-brand-navy/60">Top Directorates Snapshot</p>
        <ul className="mt-4 space-y-2 text-sm text-brand-navy">
          {enriched.slice(0, 3).map((entry, idx) => (
            <li key={entry.name} className="flex flex-col gap-1 rounded-lg bg-brand-navy/5 px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-3">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: COLOR_POOL[idx % COLOR_POOL.length] }}
                  />
                  {entry.displayName}
                </span>
                <span className="font-semibold text-brand-navy/80">Open {entry.open_total}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-brand-navy/70">
                <span>Open {entry.open ?? 0}</span>
                <span>Closed {entry.closed ?? 0}</span>
                <span>Total {entry.total ?? 0}</span>
                {typeof entry.highRiskOpen === 'number' && entry.highRiskOpen > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-red/10 px-2 py-0.5 text-brand-red">
                    HR {entry.highRiskOpen}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function RiskDeadlineScatter({
  data,
  filtersSlot,
}: {
  data: RiskPoint[];
  filtersSlot?: ReactNode;
}) {
  const URGENCY_COLOURS: Record<string, string> = {
    "<30 Days": "#E31E25",
    "30-60 Days": "#FACC15",
    ">60 Days": "#16A34A",
  };

  const getQuarterEnd = (today: Date) => {
    const year = today.getFullYear();
    const month = today.getMonth(); // 0-11
    if (month <= 2) return new Date(year, 2, 31);
    if (month <= 5) return new Date(year, 5, 30);
    if (month <= 8) return new Date(year, 8, 30);
    return new Date(year, 11, 31);
  };

  const bucketize = (point: RiskPoint, quarterEnd: Date): "<30 Days" | "30-60 Days" | ">60 Days" => {
    if (point.deadline_date) {
      const deadline = new Date(point.deadline_date);
      if (!Number.isNaN(deadline.getTime()) && deadline.getTime() > quarterEnd.getTime()) {
        return ">60 Days";
      }
    }
    if (point.days_remaining < 30) return "<30 Days";
    if (point.days_remaining <= 60) return "30-60 Days";
    return ">60 Days";
  };

  if (!data.length) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">No Risk Points</h3>
          <p className="text-sm text-brand-navy/60">Upload findings to monitor deadline pressure versus aging.</p>
        </div>
      </Card>
    );
  }

  const quarterEnd = getQuarterEnd(new Date());
  const enriched = data.map((point) => ({
    ...point,
    urgency_bucket: bucketize(point, quarterEnd),
  }));

  const grouped: Record<string, Array<RiskPoint & { urgency_bucket: string }>> = {
    "<30 Days": [],
    "30-60 Days": [],
    ">60 Days": [],
  };
  enriched.forEach((point) => {
    grouped[point.urgency_bucket] = grouped[point.urgency_bucket] || [];
    grouped[point.urgency_bucket].push(point);
  });

  const renderTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null;
    const item = payload[0].payload as RiskPoint & { urgency_bucket?: string };
    return (
      <div className="min-w-[200px] rounded-xl border border-brand-navy/10 bg-brand-navy/95 p-4 text-sm text-white shadow-xl">
        <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-white/60">
          <span>{item.urgency_bucket || 'Bucket'}</span>
          <span>{item.status}</span>
        </div>
        <h4 className="mt-2 text-base font-semibold">{item.finding_code}</h4>
        {item.directorate && <p className="text-xs text-white/70">{formatDirectorateLabel(item.directorate)}</p>}
        <dl className="mt-3 space-y-1 text-xs text-white/80">
          <div className="flex justify-between"><dt>Aging</dt><dd>{item.aging_days} days</dd></div>
          <div className="flex justify-between"><dt>Days Remaining</dt><dd>{item.days_remaining}</dd></div>
          <div className="flex justify-between"><dt>Risk</dt><dd>{item.risk_level}</dd></div>
          {item.deadline_date && <div className="flex justify-between"><dt>Deadline</dt><dd>{item.deadline_date}</dd></div>}
        </dl>
      </div>
    );
  };

  return (
    <Card className="relative overflow-hidden !p-0">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-[#EEF2FF] to-white" />
      <div className="relative flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Escalation Radar</p>
          <h3 className="text-lg font-semibold text-brand-navy">Risk vs Deadline</h3>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-2 text-xs font-medium">
            {(["<30 Days", "30-60 Days", ">60 Days"] as const).map((bucket) => (
              <span key={bucket} className="inline-flex items-center gap-2 rounded-full bg-white/50 px-3 py-1 text-brand-navy">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: URGENCY_COLOURS[bucket] }} />
                {bucket}
              </span>
            ))}
          </div>
          {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
        </div>
      </div>
      <div className="relative h-72 px-4 pb-6">
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#CBD5F5" />
            <XAxis type="number" dataKey="days_remaining" name="Days Remaining" unit="d" tick={{ fill: '#0A2A66', fontSize: 12 }} />
            <YAxis type="number" dataKey="aging_days" name="Aging" unit="d" tick={{ fill: '#0A2A66', fontSize: 12 }} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={renderTooltip} />
            {(["<30 Days", "30-60 Days", ">60 Days"] as const).map((bucket) => (
              <Scatter key={bucket} name={bucket} data={grouped[bucket] || []} fill={URGENCY_COLOURS[bucket]} shape="circle" />
            ))}
            <Legend wrapperStyle={{ paddingTop: 16 }} formatter={(value) => <span className="text-sm text-brand-navy/80">{value}</span>} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function PicWorkloadChart({
  data,
  filtersSlot,
  onSelectPic,
}: {
  data: PicSummary[];
  filtersSlot?: ReactNode;
  onSelectPic?: (picName: string) => void;
}) {
  const sorted = [...data].sort((a, b) => (b.open ?? 0) - (a.open ?? 0)).slice(0, 8);
  const hasData = sorted.some((d) => (d.total ?? 0) > 0);

  const renderOpenLabel = (props: any) => {
    const idx = typeof props?.index === 'number' ? props.index : -1;
    const row = idx >= 0 ? sorted[idx] : undefined;
    const openCount = typeof row?.open === 'number' ? row.open : 0;
    const x = (props?.x ?? 0) + (props?.width ?? 0) + 8;
    const y = (props?.y ?? 0) + (props?.height ?? 0) / 2;
    return (
      <text x={x} y={y} dy={4} fill="#0A2A66" fontSize={12} textAnchor="start">
        {`Open ${openCount}`}
      </text>
    );
  };

  if (!hasData) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">PIC Workload Pending</h3>
          <p className="text-sm text-brand-navy/60">Workload breakdown appears when findings include per-PIC tracking.</p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="relative overflow-hidden !p-0">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-[#FEF2F2] to-white" />
      <div className="relative flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Ownership</p>
          <h3 className="text-lg font-semibold text-brand-navy">PIC Workload Snapshot</h3>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-red/10 px-3 py-1 text-xs font-medium text-brand-red">
            <span className="h-2 w-2 rounded-full bg-brand-red" /> Open vs Closed
          </span>
          {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
        </div>
      </div>
      <div className="relative h-64 px-2 pb-4">
        <ResponsiveContainer>
          <BarChart data={sorted} layout="vertical" barGap={6} barCategoryGap="20%">
            <CartesianGrid strokeDasharray="3 3" stroke="#F8D7DA" horizontal={false} />
            <XAxis type="number" hide />
            <YAxis
              type="category"
              dataKey="pic"
              width={240}
              tick={{ fill: '#0A2A66', fontSize: 12, fontWeight: 600 }}
              tickLine={false}
              axisLine={false}
              interval={0}
              tickFormatter={(value: any) => {
                const label = typeof value === 'string' ? value : String(value ?? '');
                return label.length > 28 ? `${label.slice(0, 28)}…` : label;
              }}
            />
            <Tooltip
              formatter={(value: any, name: any) => [`${value}`, name === 'open' ? 'Open' : 'Closed']}
              contentStyle={{ backgroundColor: '#0A2A66', borderRadius: 12, border: 'none', color: '#fff', boxShadow: '0 10px 30px rgba(10,42,102,0.25)' }}
              itemStyle={{ color: '#fff' }}
            />
            <Bar
              dataKey="open"
              stackId="a"
              radius={[12, 12, 12, 12]}
              fill="#E31E25"
              onClick={(payload: any) => {
                const name = payload?.payload?.pic;
                if (typeof name === 'string' && onSelectPic) onSelectPic(name);
              }}
              style={{ cursor: onSelectPic ? 'pointer' : 'default' }}
            >
              <LabelList
                dataKey="open"
                content={(props: any) => {
                  const idx = typeof props?.index === 'number' ? props.index : -1;
                  const row = idx >= 0 ? sorted[idx] : undefined;
                  const closed = typeof row?.closed === 'number' ? row.closed : 0;
                  if (closed > 0) return null;
                  return renderOpenLabel(props);
                }}
              />
            </Bar>
            <Bar
              dataKey="closed"
              stackId="a"
              radius={[12, 12, 12, 12]}
              fill="#0A2A66"
              onClick={(payload: any) => {
                const name = payload?.payload?.pic;
                if (typeof name === 'string' && onSelectPic) onSelectPic(name);
              }}
              style={{ cursor: onSelectPic ? 'pointer' : 'default' }}
            >
              <LabelList
                dataKey="closed"
                content={(props: any) => {
                  const idx = typeof props?.index === 'number' ? props.index : -1;
                  const row = idx >= 0 ? sorted[idx] : undefined;
                  const closed = typeof row?.closed === 'number' ? row.closed : 0;
                  if (closed <= 0) return null;
                  return renderOpenLabel(props);
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="relative px-6 pb-6 text-sm text-brand-navy">
        <p className="text-xs uppercase tracking-[0.25em] text-brand-navy/60">Next Due</p>
        <ul className="mt-3 space-y-2">
          {sorted.slice(0, 4).map((item) => (
            <li key={item.pic} className="flex items-center justify-between rounded-lg bg-white/70 px-3 py-2">
              <span className="font-medium">{item.pic}</span>
              <div className="flex items-center gap-3 text-xs text-brand-navy/70">
                <span>Open {item.open}</span>
                <span>Closed {item.closed}</span>
                {item.nearest_deadline && <span className="rounded-full bg-brand-navy/10 px-2 py-0.5">Due {item.nearest_deadline}</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function TrendsAreaChart({
  data,
  filtersSlot,
}: {
  data: TrendPoint[];
  filtersSlot?: ReactNode;
}) {
  if (!data.length) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">No Trend Data Yet</h3>
          <p className="text-sm text-brand-navy/60">Upload more findings to populate the opened timeline.</p>
        </div>
      </Card>
    );
  }

  const formatter = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });
  const formatted = data.map((item) => {
    let label = item.period;
    try {
      const parsed = new Date(`${item.period}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        label = formatter.format(parsed);
      }
    } catch {
      // ignore parse issues, fall back to raw
    }
    return { ...item, label };
  });

  return (
    <Card className="relative overflow-hidden !p-0">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-[#EFF6FF] to-white" />
      <div className="relative flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Momentum</p>
          <h3 className="text-lg font-semibold text-brand-navy">Opened Trend</h3>
        </div>
        {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
      </div>
      <div className="relative h-64 px-2 pb-6">
        <ResponsiveContainer>
          <AreaChart data={formatted} margin={{ top: 20, right: 20, left: 0, bottom: 20 }}>
            <defs>
              <linearGradient id="openedGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563EB" stopOpacity={0.9} />
                <stop offset="95%" stopColor="#2563EB" stopOpacity={0.1} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fill: '#0A2A66', fontSize: 12 }} />
            <YAxis tick={{ fill: '#0A2A66', fontSize: 12 }} allowDecimals={false} />
            <Tooltip contentStyle={{ backgroundColor: '#0A2A66', borderRadius: 12, border: 'none', color: '#fff', boxShadow: '0 10px 30px rgba(10,42,102,0.25)' }} />
            <Area type="monotone" dataKey="opened" stroke="#2563EB" fill="url(#openedGradient)" strokeWidth={2.4} name="Opened" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function RootCauseBreakdown({
  data,
  filtersSlot,
}: {
  data: RootCauseSection[];
  filtersSlot?: ReactNode;
}) {
  const hasAny = data.some((section) => section.items.length > 0);
  if (!hasAny) {
    return (
      <Card className="relative flex flex-col items-center justify-center gap-4 !p-8 text-center text-brand-navy/70">
        <Inbox className="h-10 w-10 text-brand-navy/40" />
        <div>
          <h3 className="text-lg font-semibold text-brand-navy">Root Causes Pending</h3>
          <p className="text-sm text-brand-navy/60">Once origins and categories are captured, distribution will render here.</p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-white via-[#F1F5F9] to-white" />
      <div className="relative space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-brand-navy/60">Root Cause</p>
            <h3 className="text-lg font-semibold text-brand-navy">Breakdown Overview</h3>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-navy/10 px-3 py-1 text-xs font-medium text-brand-navy">
              <span className="h-2 w-2 rounded-full bg-brand-red" /> Top factors
            </span>
            {filtersSlot ? <div className="flex flex-wrap justify-end gap-2">{filtersSlot}</div> : null}
          </div>
        </div>
        <div className="grid gap-5">
          {data.map((section) => {
            if (!section.items.length) return null;
            const max = Math.max(...section.items.map((item) => item.value || 0), 1);
            return (
              <div key={section.title} className="space-y-3">
                <div className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-navy/60">{section.title}</div>
                <ul className="space-y-2">
                  {section.items.slice(0, 6).map((item, idx) => {
                    const ratio = Math.max(0, Math.min(1, item.value / max));
                    return (
                      <li key={`${section.title}-${item.label}`} className="space-y-1 rounded-xl bg-white/70 px-3 py-2">
                        <div className="flex items-center justify-between text-sm text-brand-navy">
                          <span className="flex items-center gap-3">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: idx === 0 ? '#E31E25' : idx === 1 ? '#2563EB' : '#0A2A66' }} />
                            {item.label}
                          </span>
                          <span className="font-semibold text-brand-navy/80">{item.value}</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-brand-navy/10">
                          <div className="h-full rounded-full bg-gradient-to-r from-brand-navy via-[#2563EB] to-brand-red" style={{ width: `${ratio * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
