import { clsx } from 'clsx';

export function RiskBadge({ risk }: { risk: 'Low' | 'Medium' | 'High' | 'Critical' }) {
  const styles = risk === 'Critical'
    ? 'bg-red-100 text-red-800'
    : risk === 'High'
    ? 'bg-orange-100 text-orange-800'
    : risk === 'Medium'
    ? 'bg-yellow-100 text-yellow-800'
    : 'bg-emerald-100 text-emerald-800';
  return <span className={clsx('text-xs px-2 py-1 rounded', styles)}>{risk}</span>;
}

export function StatusBadge({ status }: { status: 'Open' | 'In Progress' | 'Closed' }) {
  const styles = status === 'Open'
    ? 'bg-emerald-100 text-emerald-700'
    : status === 'In Progress'
    ? 'bg-amber-100 text-amber-700'
    : 'bg-slate-200 text-slate-600';
  return <span className={clsx('text-xs px-2 py-1 rounded', styles)}>{status}</span>;
}