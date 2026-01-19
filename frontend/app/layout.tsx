import './globals.css';
import { ReactNode } from 'react';
import AppShell from '../components/AppShell';

export const metadata = {
  title: 'Audit Monitoring Center',
  description: 'ACC Frontend',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
