'use client';

import { clsx } from 'clsx';
import { formatDirectorateLabel } from '../lib/directorate';
import { X } from 'lucide-react';

export type ChartFilterState = {
  startDate: string;
  endDate: string;
  status: string;
  directorate: string;
};

type Props = {
  value: ChartFilterState;
  onChange: (next: ChartFilterState) => void;
  directorateOptions?: string[];
  showDates?: boolean;
  showStatus?: boolean;
  showDirectorate?: boolean;
  showClear?: boolean;
  className?: string;
};

export default function ChartInlineFilters({
  value,
  onChange,
  directorateOptions = [],
  showDates = true,
  showStatus = true,
  showDirectorate = true,
  showClear = true,
  className,
}: Props) {
  const inputBase =
    'h-8 rounded-lg border border-brand-navy/15 bg-white/80 px-2 text-xs text-brand-navy shadow-sm outline-none focus:ring-2 focus:ring-brand-navy/25';

  const hasAnyValue = Boolean(value.startDate || value.endDate || value.status || value.directorate);

  const clearAll = () => {
    onChange({ startDate: '', endDate: '', status: '', directorate: '' });
  };

  return (
    <div className={clsx('flex flex-wrap items-center justify-end gap-2', className)}>
      {showDates ? (
        <>
          <input
            type="date"
            className={clsx(inputBase, 'w-[138px]')}
            value={value.startDate}
            onChange={(e) => onChange({ ...value, startDate: e.target.value })}
            aria-label="Start date"
          />
          <input
            type="date"
            className={clsx(inputBase, 'w-[138px]')}
            value={value.endDate}
            onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            aria-label="End date"
          />
        </>
      ) : null}

      {showStatus ? (
        <select
          className={clsx(inputBase, 'w-[128px]')}
          value={value.status}
          onChange={(e) => onChange({ ...value, status: e.target.value })}
          aria-label="Status"
        >
          <option value="">All</option>
          <option value="Open">Open</option>
          <option value="Closed">Closed</option>
        </select>
      ) : null}

      {showDirectorate ? (
        <select
          className={clsx(inputBase, 'w-[220px]')}
          value={value.directorate}
          onChange={(e) => onChange({ ...value, directorate: e.target.value })}
          aria-label="Directorate"
        >
          <option value="">All Directorates</option>
          {directorateOptions.map((d) => (
            <option key={d} value={d}>
              {formatDirectorateLabel(d, d)}
            </option>
          ))}
        </select>
      ) : null}

      {showClear && hasAnyValue ? (
        <button
          type="button"
          onClick={clearAll}
          className={clsx(
            'h-8 w-8 grid place-items-center rounded-lg border border-slate-300 bg-white/80 text-brand-navy shadow-sm transition-all hover:bg-white focus:outline-none focus:ring-2 focus:ring-slate-300 focus:ring-offset-1'
          )}
          aria-label="Clear filters"
          title="Clear filters"
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  );
}
