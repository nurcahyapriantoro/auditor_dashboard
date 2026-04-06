import Link from 'next/link';
import Card from '../../../components/ui/Card';
import ChartGuideNav from '../../../components/ChartGuideNav';
import { CHART_DOCS } from '../../../lib/chartDocs';

export const metadata = {
  title: 'Chart Guide - Auditor Dashboard',
};

export default function ChartsDocsIndexPage() {
  return (
    <div className="w-full px-3 sm:px-6 lg:px-10 space-y-6">
      <ChartGuideNav />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold text-brand-navy">Panduan Chart</h1>
        <p className="text-sm text-slate-600">
          Halaman ini menjelaskan chart yang saat ini tampil di <span className="font-semibold">/dashboard</span>: sumber data dari Excel, preprocessing saat upload, dan cara perhitungannya.
        </p>
        <p className="text-xs text-slate-500">
          Catatan: filter (tanggal, status, directorate) diterapkan via query params di endpoint chart terkait. Beberapa chart juga punya drill-down modal ketika elemen chart diklik.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {CHART_DOCS.map((doc) => (
          <Link key={doc.slug} href={`/docs/charts/${doc.slug}`} className="block">
            <Card className="h-full hover:-translate-y-0.5 transition-transform">
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-[0.2em] text-slate-500">{doc.relatedComponent}</div>
                <h2 className="text-lg font-semibold text-brand-navy">{doc.title}</h2>
                <p className="text-sm text-slate-600">{doc.subtitle}</p>
                <div className="pt-2 text-xs text-slate-500">
                  API: {doc.apiEndpoints.join(' · ')}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
