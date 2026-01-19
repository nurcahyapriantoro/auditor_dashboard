import Link from 'next/link';
import { notFound } from 'next/navigation';
import Card from '../../../../components/ui/Card';
import ChartGuideNav from '../../../../components/ChartGuideNav';
import { CHART_DOC_BY_SLUG } from '../../../../lib/chartDocs';

export default function ChartDocPage({ params }: { params: { slug: string } }) {
  const doc = CHART_DOC_BY_SLUG[params.slug];
  if (!doc) return notFound();

  return (
    <div className="w-full px-3 sm:px-6 lg:px-10 space-y-6">
      <ChartGuideNav />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Panduan Chart</div>
          <h1 className="text-2xl font-semibold text-brand-navy">{doc.title}</h1>
          <p className="text-sm text-slate-600">{doc.subtitle}</p>
        </div>
        <Link
          href="/docs/charts"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-brand-navy shadow-sm hover:shadow"
        >
          Kembali
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-navy">Sumber Data</h2>
            <div className="text-sm text-slate-700">
              <div><span className="font-semibold">Component:</span> {doc.relatedComponent}</div>
              <div className="mt-2">
                <div className="font-semibold">API Endpoint</div>
                <ul className="mt-1 list-disc pl-5">
                  {doc.apiEndpoints.map((ep) => (
                    <li key={ep}>{ep}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-navy">Excel (Input)</h2>
            <div className="text-sm text-slate-700">
              <div><span className="font-semibold">Sheet:</span> {doc.excelSheet}</div>
              <div className="mt-2">
                <div className="font-semibold">Kolom yang berkontribusi</div>
                <ul className="mt-1 list-disc pl-5">
                  {doc.excelColumns.map((col) => (
                    <li key={col}>{col}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-brand-navy">Preprocessing (Saat Upload)</h2>
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {doc.preprocessingSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          <div className="text-xs text-slate-500">
            Referensi utama preprocessing ada di backend (services data processing) yang membentuk kolom-kolom turunan seperti deadline_date, aging_days, remaining_days, dan pic_details.
          </div>
        </div>
      </Card>

      <Card>
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-brand-navy">Cara Hitung Chart</h2>
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {doc.calculationNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      </Card>

      {doc.filterNotes?.length ? (
        <Card>
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-navy">Catatan Filter</h2>
            <ul className="list-disc pl-5 text-sm text-slate-700">
              {doc.filterNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </Card>
      ) : null}

      <div className="text-xs text-slate-500">
        Butuh chart baru atau ingin filter backend benar-benar diterapkan untuk semua chart? Tinggal bilang chart mana yang diprioritaskan.
      </div>
    </div>
  );
}
