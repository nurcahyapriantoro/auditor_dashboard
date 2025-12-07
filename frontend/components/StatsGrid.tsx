import { ActivitySquare, CheckCircle2, AlertTriangle, Flame } from 'lucide-react';

export interface Stats {
  total_findings: number;
  completion_rate: number;
  critical_overdue: number;
  high_risk_open: number;
}

export default function StatsGrid({ stats }: { stats: Stats }) {
  const cards = [
    {
      title: 'Total Findings',
      value: stats.total_findings,
      icon: ActivitySquare,
      color: 'text-slate-700',
    },
    {
      title: 'Completion Rate',
      value: `${stats.completion_rate}%`,
      icon: CheckCircle2,
      color: 'text-green-600',
    },
    {
      title: 'Critical Overdue',
      value: stats.critical_overdue,
      icon: AlertTriangle,
      color: 'text-red-600',
    },
    {
      title: 'High Risk Open',
      value: stats.high_risk_open,
      icon: Flame,
      color: 'text-orange-600',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <div key={c.title} className="card p-5">
          <div className="flex items-center gap-3">
            <c.icon className={`h-6 w-6 ${c.color}`} />
            <div className="text-sm text-slate-500">{c.title}</div>
          </div>
          <div className="mt-2 text-2xl font-bold">{c.value}</div>
        </div>
      ))}
    </div>
  );
}
