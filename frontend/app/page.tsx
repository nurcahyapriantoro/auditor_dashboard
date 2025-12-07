import HeaderBar from "../components/Header";
import DashboardInteractive from "../components/Dashboard";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/stats`, { next: { revalidate: 30 } });
    return await res.json();
  } catch {
    return { total_findings: 0, completion_rate: 0, critical_overdue: 0, high_risk_open: 0, last_updated_at: null };
  }
}

async function fetchMetrics() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/metrics`, { next: { revalidate: 60 } });
    return await res.json();
  } catch {
    return { aging_buckets: { '<30 Days': 0, '30-60 Days': 0, '>60 Days': 0 }, directorate_counts: {} } as any;
  }
}

export default async function DashboardPage() {
  return (
    <div className="space-y-6">
      <HeaderBar />
      <div className="container mx-auto px-4 md:px-6 space-y-6">
        <DashboardInteractive />
      </div>
    </div>
  );
}
