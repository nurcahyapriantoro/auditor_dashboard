import { clsx } from 'clsx';
export default function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={clsx('card p-6 rounded-2xl bg-white/80 backdrop-blur-sm shadow-md border border-slate-200 hover:shadow-lg transition-shadow', className)}>
      {children}
    </div>
  );
}