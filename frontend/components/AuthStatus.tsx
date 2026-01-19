'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Button from './ui/Button';
import { LogOut, ShieldCheck } from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8000';
const AUTH_ENABLED = (process.env.NEXT_PUBLIC_AUTH_ENABLED || 'false').toLowerCase() === 'true';

export default function AuthStatus() {
  const router = useRouter();
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!AUTH_ENABLED) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/auth/me`, { credentials: 'include' });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (!cancelled) {
          setUsername(data?.username || 'admin');
        }
      } catch {
        // ignore
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const logout = async () => {
    if (!AUTH_ENABLED) return;
    setLoading(true);
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => null);
    } finally {
      // Clear UX cookie so middleware blocks subsequent routes.
      document.cookie = 'acc_logged_in=; Path=/; Max-Age=0; SameSite=Lax';
      setLoading(false);
      router.replace('/login');
    }
  };

  if (!AUTH_ENABLED) return null;

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-2 border border-white/25 backdrop-blur-md shadow-lg">
      <div className="leading-tight">
        <p className="text-[11px] uppercase tracking-wide text-white/70 flex items-center gap-2">
          <ShieldCheck size={12} />
          Signed in
        </p>
        <p className="text-sm font-semibold">{username || 'Admin'}</p>
      </div>
      <Button
        variant="secondary"
        className="ml-2 px-3 py-2 rounded-xl bg-white/85 hover:bg-white text-brand-navy"
        onClick={logout}
        disabled={loading}
        title="Logout"
      >
        <span className="inline-flex items-center gap-2">
          <LogOut size={16} />
          {loading ? 'Logging out…' : 'Logout'}
        </span>
      </Button>
    </div>
  );
}
