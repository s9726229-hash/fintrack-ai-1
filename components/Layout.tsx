import React, { useEffect, useRef } from 'react';
import { ViewState } from '../types';
import { Theme } from '../hooks/useTheme';
import { Sidebar } from './layout/Sidebar';
import { MobileHeader } from './layout/MobileHeader';
import { MobileBottomNav } from './layout/MobileBottomNav';

interface LayoutProps {
  children: React.ReactNode;
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
  isEnrichingInBackground?: boolean;
  theme: Theme;
  onToggleTheme: () => void;
}

export const Layout: React.FC<LayoutProps> = ({
  children,
  currentView,
  onChangeView,
  isEnrichingInBackground = false,
  theme,
  onToggleTheme,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [currentView]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col md:flex-row font-sans selection:bg-[var(--accent-soft)] selection:text-[var(--accent-text)]">
      {/* Desktop Sidebar */}
      <Sidebar
        currentView={currentView}
        onChangeView={onChangeView}
        isEnrichingInBackground={isEnrichingInBackground}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Mobile Header (Hidden on Desktop) */}
        <MobileHeader onChangeView={onChangeView} theme={theme} onToggleTheme={onToggleTheme} />

        {/* Scrollable Content with modern max-width rhythm */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 pt-4 pb-24 md:px-8 md:py-7">
          <div className="max-w-6xl mx-auto w-full">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation (Hidden on Desktop) */}
      <MobileBottomNav currentView={currentView} onChangeView={onChangeView} />
    </div>
  );
};
