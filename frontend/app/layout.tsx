import './globals.css';
import { ReactNode } from 'react';
import Image from 'next/image';

export const metadata = {
  title: 'Audit Monitoring Center',
  description: 'ACC Frontend',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="relative overflow-hidden bg-gradient-to-r from-brand-navy via-[#0C48C8] to-brand-red text-white shadow-[0_12px_40px_rgba(10,42,102,0.25)]">
          <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.6),_transparent_60%)]" />
          <div className="absolute -left-14 top-8 h-32 w-32 rounded-full bg-white/15 blur-2xl" />
          <div className="absolute -right-16 -top-10 h-36 w-36 rounded-full bg-brand-red/40 blur-3xl" />
          <div className="container relative py-5 flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="relative h-12 w-12 overflow-hidden rounded-2xl bg-white/90 shadow-lg shadow-brand-navy/40">
                <Image src="/uploads/logo_pertamina.png" alt="Pertamina" fill priority sizes="48px" className="object-contain p-1" />
              </div>
              <div>
                <h1 className="text-2xl font-bold leading-tight tracking-tight drop-shadow-[0_4px_12px_rgba(0,0,0,0.25)]">
                  Audit Monitoring Center
                </h1>
                <p className="text-sm text-white/85">Pertamina | Corporate Internal Audit</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-2 border border-white/25 backdrop-blur-md shadow-lg animate-slide-in">
              <div className="h-8 w-8 rounded-full bg-white/60 flex items-center justify-center text-brand-navy font-semibold">U</div>
              <div>
                <p className="text-xs uppercase tracking-wide text-white/70">Signed in as</p>
                <p className="text-sm font-semibold">User</p>
              </div>
            </div>
          </div>
        </header>
        <main className="w-full px-3 sm:px-6 lg:px-10 py-8">{children}</main>
      </body>
    </html>
  );
}
