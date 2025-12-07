import UploadCard from "../../components/UploadCard";
import HeaderBar from "../../components/Header";
import Card from "../../components/ui/Card";
import { ShieldCheck, FileSpreadsheet, AlertCircle } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export default function UploadPage() {
  return (
    <div className="space-y-6">
      <HeaderBar />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px] items-start">
        <Card className="relative overflow-hidden animate-slide-in">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-navy/5 via-white to-slate-200/40" />
          <div className="relative space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-brand-navy text-white shadow">
                <FileSpreadsheet size={24} />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-slate-800">Upload Guidelines</h3>
                    <p className="text-slate-500 text-sm">Review the checklist below to ensure your audit dataset is ready before submitting.</p>
              </div>
            </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3 rounded-2xl border border-brand-navy/10 bg-white/80 p-4 shadow-soft">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-navy/80">Accepted File Types</h3>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>Spreadsheet (.xlsx) exported directly from the Ideagen / ACC audit template.</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>Comma-separated values (.csv) encoded in UTF-8 without byte order mark (BOM).</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-amber-500" />
                        <span>Maximum file size 5 MB per upload. Split larger datasets before submitting.</span>
                      </li>
                    </ul>
                  </div>
                  <div className="space-y-3 rounded-2xl border border-brand-navy/10 bg-white/80 p-4 shadow-soft">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-navy/80">Required Columns</h3>
                    <p className="text-xs text-slate-500">All records must include the following columns with non-empty values:</p>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li>Finding Code</li>
                      <li>Directorate</li>
                      <li>Issue Title</li>
                      <li>Risk Level (Low, Medium, High, or Critical)</li>
                      <li>Status (Open or Closed)</li>
                      <li>Finding Date (YYYY-MM-DD)</li>
                    </ul>
                  </div>
                  <div className="space-y-3 rounded-2xl border border-brand-navy/10 bg-white/80 p-4 shadow-soft">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-navy/80">Optional Enhancements</h3>
                    <p className="text-xs text-slate-500">Supplying these columns enriches analytics and filtering but is not mandatory:</p>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li>PIC Name (single value or consolidated list)</li>
                      <li>Assignment Name &amp; Assignment Period</li>
                      <li>Origin, Company, and Function</li>
                      <li>Deadline Date (YYYY-MM-DD)</li>
                      <li>Description and Recommendation Category</li>
                    </ul>
                  </div>
                  <div className="space-y-3 rounded-2xl border border-brand-navy/10 bg-white/80 p-4 shadow-soft">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-brand-navy/80">Data Quality Checks</h3>
                    <ul className="space-y-2 text-sm text-slate-600">
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>Trim leading/trailing spaces and remove blank rows.</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>Ensure dates use ISO format (YYYY-MM-DD) and numeric columns contain digits only.</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />
                        <span>Confirm enum values match the dropdown options in the dashboard.</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-amber-500" />
                        <span>Rows with missing required data will be skipped and reported in the upload log.</span>
                      </li>
                    </ul>
                  </div>
                </div>
          </div>
        </Card>
        <UploadCard apiBase={API_BASE} />
      </div>
    </div>
  );
}
