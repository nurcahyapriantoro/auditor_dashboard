"use client";
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/upload', label: 'Upload' },
  { href: '/findings', label: 'Findings' },
  { href: '/docs/charts', label: 'Chart Guide' },
];

export default function HeaderBar() {
  const pathname = usePathname();
  const [lastUpdated, setLastUpdated] = useState<string>("Loading...");
  const [lastFilename, setLastFilename] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    async function loadStatsTimestamp() {
      try {
        const res = await fetch(`${API_BASE}/api/v1/stats`, { cache: 'no-store', credentials: 'include' });
        const data = await res.json();
        if (!isMounted) return;

        setLastFilename(typeof data?.last_uploaded_filename === 'string' ? data.last_uploaded_filename : '');

        if (data?.last_updated_at) {
          const parsed = new Date(data.last_updated_at);
          if (!Number.isNaN(parsed.getTime())) {
            const formatted = new Intl.DateTimeFormat('en-US', {
              dateStyle: 'long',
              timeStyle: 'short',
            }).format(parsed);
            setLastUpdated(formatted);
            return;
          }
        }
        setLastUpdated('No data available');
      } catch {
        if (isMounted) {
          setLastUpdated('No data available');
          setLastFilename('');
        }
      }
    }
    loadStatsTimestamp();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <div className="mb-8 w-full px-3 sm:px-6 lg:px-10">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-brand-navy via-[#1B4DCF] to-brand-red p-6 text-white shadow-[0_20px_45px_rgba(10,42,102,0.25)] animate-slide-in">
        <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_top,_#ffffff66,_transparent_60%)]" />
        <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/20 blur-2xl" />
        <div className="absolute -left-16 bottom-0 h-32 w-32 rounded-full bg-brand-red/30 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-4 py-1 text-[11px] font-semibold tracking-[0.25em] uppercase bg-white/15 rounded-full border border-white/25 backdrop-blur-sm">
              <Sparkles size={14} strokeWidth={1.75} />
              Pertamina Internal Audit
            </div>
            <h2 className="text-3xl lg:text-4xl font-bold tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.25)]">
              Audit Monitoring Center
            </h2>
            <p className="text-sm lg:text-base text-white/85 max-w-2xl leading-relaxed">
              Integrate audit intelligence into Pertamina&apos;s visual identity. Monitor all assignments comprehensively through an interactive Command Center designed for executive decision-making.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 w-full lg:w-auto">
            <div className="rounded-2xl bg-white/18 backdrop-blur-sm px-5 py-4 border border-white/30 shadow-lg">
              <div className="text-[11px] uppercase tracking-wide text-white/70">Last Update</div>
              <div className="text-sm font-semibold lg:text-base whitespace-nowrap">{lastUpdated}</div>
              {lastFilename ? (
                <div className="mt-1 text-[12px] text-white/80 truncate" title={lastFilename}>
                  {lastFilename}
                </div>
              ) : null}
            </div>
            <div className="rounded-2xl bg-white/18 backdrop-blur-sm px-5 py-4 border border-white/30 shadow-lg">
              <div className="text-[11px] uppercase tracking-wide text-white/70">Active Area</div>
              <div className="text-lg font-semibold">Corporate Audit</div>
            </div>
          </div>
        </div>
      </div>
      <nav className="mt-5 flex flex-wrap items-center gap-3">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link group relative overflow-hidden rounded-2xl px-5 py-2.5 font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-brand-navy/40 ${
                active
                  ? 'bg-gradient-to-r from-brand-navy via-[#0C48C8] to-brand-red text-white shadow-lg shadow-brand-navy/30'
                  : 'bg-white text-brand-navy border border-slate-200 shadow-sm hover:-translate-y-0.5 hover:shadow-lg'
              }`}
            >
              <span className="flex items-center gap-2">
                {item.label}
                <ChevronRight size={16} strokeWidth={1.75} className={`transition-transform ${active ? 'translate-x-1 opacity-90' : 'group-hover:translate-x-1 group-hover:opacity-80 opacity-0'}`} />
              </span>
              <span className="nav-shimmer" />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
