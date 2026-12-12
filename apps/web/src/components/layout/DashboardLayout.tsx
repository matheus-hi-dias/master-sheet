import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { WebSyncStatusBanner } from './WebSyncStatusBanner';

export function DashboardLayout() {
  return (
    <div className="min-h-screen bg-bg-app flex flex-col lg:flex-row">
      <Sidebar />
      <div className="flex-1 lg:pl-[220px] pb-16 lg:pb-0 flex flex-col">
        <WebSyncStatusBanner />
        {/* The Outlet renders the child routes (e.g. Dashboard, TemplatesHub) */}
        <main className="w-full flex-1 relative">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
