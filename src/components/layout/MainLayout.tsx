/**
 * Main Layout Component
 * TitleBar at top, then sidebar + content below.
 */
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TitleBar } from './TitleBar';
import { OfficePanel } from './OfficePanel';
import { useSettingsStore } from '@/stores/settings';

export function MainLayout() {
  const officePanelOpen = useSettingsStore((s) => s.officePanelOpen);

  return (
    <div data-testid="main-layout" className="flex h-screen flex-col overflow-hidden bg-background">
      {/* Title bar: drag region on macOS, icon + controls on Windows */}
      <TitleBar />

      {/* Below the title bar: sidebar + content */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main data-testid="main-content" className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
        {officePanelOpen && <OfficePanel />}
      </div>
    </div>
  );
}
