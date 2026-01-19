import Image from 'next/image';
import Skeleton from '../../components/ui/Skeleton';

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="px-3 sm:px-6 lg:px-10 pt-4">
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 overflow-hidden rounded-xl bg-white shadow">
            <Image src="/uploads/logo_pertamina.png" alt="Pertamina" fill sizes="40px" className="object-contain p-1" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.28em] text-slate-500">Audit Monitoring Center</div>
            <div className="text-sm font-semibold text-slate-900">Loading dashboard…</div>
          </div>
        </div>
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div className="h-full w-2/3 animate-pulse bg-gradient-to-r from-brand-navy via-[#0C48C8] to-brand-red" />
        </div>
      </div>

      <div className="px-3 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-9 w-32" />
        </div>
      </div>

      <div className="w-full px-3 sm:px-6 lg:px-10 space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-[320px] w-full" />
          <Skeleton className="h-[320px] w-full" />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-[360px] w-full" />
          <Skeleton className="h-[360px] w-full" />
        </div>
      </div>
    </div>
  );
}
