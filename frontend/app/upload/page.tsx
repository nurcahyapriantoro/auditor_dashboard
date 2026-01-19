import UploadCard from "../../components/UploadCard";
import HeaderBar from "../../components/Header";
import Card from "../../components/ui/Card";
import AuthGate from "../../components/AuthGate";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export default function UploadPage() {
  return (
    <div className="space-y-6">
      <AuthGate />
      <HeaderBar />
      <div className="w-full px-3 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <Card className="relative overflow-hidden animate-slide-in">
            <div className="absolute inset-0 bg-gradient-to-br from-brand-navy/5 via-white to-slate-200/40" />
            <div className="relative">
              <h3 className="text-lg font-semibold text-slate-800">Upload Dataset</h3>
              <p className="mt-1 text-sm text-slate-600">
                File must be <span className="font-semibold">.xlsx</span> and the sheet name must match the ACC export template.
              </p>
            </div>
          </Card>
          <UploadCard apiBase={API_BASE} />
        </div>
      </div>
    </div>
  );
}
