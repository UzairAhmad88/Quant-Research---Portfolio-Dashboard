import React from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from '../navigation/CommandPalette';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { DEFAULT_SYMBOLS, dataSourceOf } from '../../lib/realLifeEngine';
import { useAppStore } from '../../store/appStore';

export const AppShell: React.FC = () => {
  const { isSidebarCollapsed } = useAppStore();

  const simulated = DEFAULT_SYMBOLS.filter((s) => dataSourceOf(s) === 'simulated');

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#17211B] flex selection:bg-[#DCFCE7] selection:text-[#14532D]">
      {/* Persistent Sidebar (Desktop & Mobile Drawer) */}
      <Sidebar />

      {/* Top Header Bar */}
      <TopBar />

      {/* Command Palette (Ctrl + K Modal) */}
      <CommandPalette />

      {/* Notification Center (Slide-over Drawer) */}
      <NotificationCenter />

      {/* Main Content Area */}
      <main
        className={`flex-1 pt-14 transition-all duration-200 ease-in-out min-h-screen ${
          isSidebarCollapsed ? 'ml-0 md:ml-16' : 'ml-0 md:ml-60'
        }`}
      >
        <div className="p-4 sm:p-6 max-w-[1600px] mx-auto">
          {simulated.length > 0 && (
            <p role="status" className="mb-4 px-3 py-2 text-xs rounded-md bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E]">
              Real prices could not be loaded for {simulated.join(', ')}. Figures for them use simulated sample data. Reload to try again.
            </p>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  );
};
