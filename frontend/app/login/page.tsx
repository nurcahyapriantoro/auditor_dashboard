import { Suspense } from 'react';
import LoginClient from './LoginClient';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh] grid place-items-center text-slate-600">Loading…</div>}>
      <LoginClient />
    </Suspense>
  );
}
