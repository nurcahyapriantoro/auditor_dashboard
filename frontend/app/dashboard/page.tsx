import HeaderBar from "../../components/Header";
import DashboardInteractive from "../../components/Dashboard";
import AuthGate from "../../components/AuthGate";

export default async function DashboardPage() {
  return (
    <div className="space-y-6">
      <AuthGate />
      <HeaderBar />
      <div className="w-full px-3 sm:px-6 lg:px-10 space-y-6">
        <DashboardInteractive />
      </div>
    </div>
  );
}
