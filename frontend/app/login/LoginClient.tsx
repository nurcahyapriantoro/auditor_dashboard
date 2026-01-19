'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Toast from '../../components/ui/Toast';
import { Loader2, ShieldCheck } from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8000';

export default function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = useMemo(() => {
    const next = searchParams.get('next');
    if (!next || next === '/') return '/dashboard';
    return next;
  }, [searchParams]);

  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/auth/me`, { credentials: 'include' });
        // If backend has auth disabled, /me returns 404; stay on login.
        if (!cancelled && res.status === 404) {
          return;
        }
        if (!cancelled && res.ok) {
          setRedirecting(true);
          router.replace(nextPath);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);

    setLoading(true);
    setRedirecting(false);
    let willRedirect = false;
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password }),
      });

      if (res.status === 404) {
        // Backend returns 404 when ACC_AUTH_ENABLED=false.
        setToast({ message: 'Auth is disabled on the API (ACC_AUTH_ENABLED=false). Enable it to use login.', type: 'info' });
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.detail || 'Login failed');
      }

      // UX-only marker for Next middleware; backend cookie remains the real auth.
      document.cookie = `acc_logged_in=1; Path=/; Max-Age=${60 * 60 * 12}; SameSite=Lax`;

      setToast({ message: 'Signed in successfully.', type: 'success' });
      willRedirect = true;
      setRedirecting(true);
      router.replace(nextPath);
    } catch (err: any) {
      setToast({ message: err?.message || 'Login failed', type: 'error' });
    } finally {
      // Keep the overlay visible during navigation to the dashboard.
      if (!willRedirect) setLoading(false);
    }
  };

  return (
    <div className="relative isolate h-screen w-screen overflow-hidden grid place-items-center px-4 py-10">
      {(loading || redirecting) && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/25 bg-white/90 px-6 py-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="relative h-10 w-10 overflow-hidden rounded-xl bg-white shadow">
                <Image src="/uploads/logo_pertamina.png" alt="Pertamina" fill sizes="40px" className="object-contain p-1" />
              </div>
              <div className="min-w-0">
                <div className="text-xs uppercase tracking-[0.28em] text-slate-500">Audit Monitoring Center</div>
                <div className="text-sm font-semibold text-slate-900">{redirecting ? 'Opening dashboard…' : 'Signing in…'}</div>
              </div>
              <div className="ml-auto rounded-xl bg-brand-navy/10 p-2">
                <Loader2 className="h-5 w-5 animate-spin text-brand-navy" />
              </div>
            </div>

            <div className="mt-4 text-xs text-slate-600">Please wait. This may take a moment on first load.</div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-full w-2/3 animate-pulse bg-gradient-to-r from-brand-navy via-[#0C48C8] to-brand-red" />
            </div>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-br from-brand-navy via-[#0C48C8] to-brand-red" />
      <div className="pointer-events-none absolute inset-0 z-0 opacity-35 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.65),_transparent_55%)]" />
      <div className="pointer-events-none absolute -left-24 top-16 h-64 w-64 z-0 rounded-full bg-white/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-10 h-64 w-64 z-0 rounded-full bg-brand-red/35 blur-3xl" />

      <div className="relative z-10 w-full max-w-[920px] grid gap-6 lg:grid-cols-[1.2fr_0.9fr] items-stretch">
        <div className="relative overflow-hidden rounded-3xl border border-white/25 bg-white/10 backdrop-blur-md p-8 text-white shadow-[0_30px_80px_rgba(0,0,0,0.28)] animate-slide-in">
          <div className="flex items-center gap-4">
            <div className="relative h-14 w-14 overflow-hidden rounded-2xl bg-white/90 shadow-lg shadow-brand-navy/40">
              <Image src="/uploads/logo_pertamina.png" alt="Pertamina" fill priority sizes="56px" className="object-contain p-1" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-white/75">Audit Monitoring Center</p>
              <h1 className="text-3xl font-bold tracking-tight">Admin Console</h1>
            </div>
          </div>

          <div className="mt-8 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm">
              <ShieldCheck size={16} />
              Secure access for Corporate Internal Audit
            </div>
            <p className="text-white/85 leading-relaxed max-w-xl">
              Sign in to upload datasets, manage findings, and review analytics. This dashboard uses a secure session cookie on the API.
            </p>
          </div>
        </div>

        <Card className="relative overflow-hidden rounded-3xl bg-white/90">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-navy/5 via-white to-slate-200/40" />
          <div className="relative">
            <h2 className="text-xl font-semibold text-slate-900">Sign in</h2>
            <p className="text-sm text-slate-500 mt-1">Use your admin credential to continue.</p>

            <form className="mt-6 space-y-4" onSubmit={onSubmit}>
              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">Username</label>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-navy/30"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  placeholder="admin"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">Password</label>
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-navy/30"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                />
              </div>

              <Button className="w-full py-3 rounded-xl" disabled={loading}>
                {redirecting ? 'Opening dashboard…' : loading ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>
          </div>
        </Card>
      </div>

      <Toast message={toast?.message || null} type={toast?.type} />
    </div>
  );
}
