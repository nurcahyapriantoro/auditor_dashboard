'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8000';
const AUTH_ENABLED = (process.env.NEXT_PUBLIC_AUTH_ENABLED || 'false').toLowerCase() === 'true';

export default function AuthGate() {
  const router = useRouter();
  const pathname = usePathname();
  const [checked, setChecked] = useState(!AUTH_ENABLED);

  useEffect(() => {
    if (!AUTH_ENABLED) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/auth/me`, { credentials: 'include' });
        if (!res.ok) {
          throw new Error('unauth');
        }
        if (!cancelled) {
          setChecked(true);
        }
      } catch {
        if (!cancelled) {
          // Clear UX cookie so middleware blocks subsequent nav.
          document.cookie = 'acc_logged_in=; Path=/; Max-Age=0; SameSite=Lax';
          router.replace(`/login?next=${encodeURIComponent(pathname || '/')}`);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, router]);

  if (!checked) return null;
  return null;
}
