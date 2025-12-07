import { clsx } from 'clsx';

type Variant = 'primary' | 'secondary' | 'ghost';

export default function Button({ className, children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const variant: Variant = (props as any).variant || 'primary';
  const base = 'px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2';
  const styles: Record<Variant, string> = {
    primary: 'bg-gradient-to-r from-brand-navy via-[#0C48C8] to-brand-red text-white shadow-md shadow-brand-navy/25 hover:-translate-y-0.5 hover:shadow-xl focus:ring-brand-navy/40',
    secondary: 'bg-white text-brand-navy border border-slate-300 hover:bg-slate-50 focus:ring-slate-300',
    ghost: 'bg-transparent text-brand-navy hover:bg-slate-100',
  };
  return (
    <button className={clsx(base, styles[variant], className)} {...props}>
      {children}
    </button>
  );
}