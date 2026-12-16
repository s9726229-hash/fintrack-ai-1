import React from 'react';
import { ViewState } from '../../types';
import { Theme } from '../../hooks/useTheme';
import { APP_VERSION } from '../../services/appVersion';
import {
  LayoutGrid,
  PieChart,
  ScrollText,
  Target,
  CalendarClock,
  Settings,
  TrendingUp,
  Loader2,
  ListTree,
  Moon,
  Sun,
} from 'lucide-react';

interface SidebarProps {
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
  isEnrichingInBackground?: boolean;
  theme: Theme;
  onToggleTheme: () => void;
}

const NavItem = ({
  view,
  current,
  icon: Icon,
  label,
  onClick,
  loading = false,
}: {
  view: ViewState;
  current: ViewState;
  icon: any;
  label: string;
  onClick: (v: ViewState) => void;
  loading?: boolean;
}) => {
  const isActive = view === current;
  return (
    <button
      type="button"
      onClick={() => onClick(view)}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      className={`group relative flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-sm transition-all duration-150 ${
        isActive
          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] font-medium'
      }`}
    >
      {isActive && (
        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-[var(--accent)]" />
      )}
      <div className="flex items-center gap-3">
        <Icon
          size={18}
          strokeWidth={isActive ? 2.2 : 1.8}
          className={
            isActive
              ? 'text-[var(--accent-text)]'
              : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors'
          }
        />
        <span className="tracking-wide">{label}</span>
      </div>
      {loading && <Loader2 size={14} className="animate-spin text-[var(--text-muted)]" />}
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onChangeView,
  isEnrichingInBackground = false,
  theme,
  onToggleTheme,
}) => {
  const [apiStatus, setApiStatus] = React.useState({ finmind: 'online' });

  React.useEffect(() => {
    const handleStatusChange = (e: any) => {
      setApiStatus(prev => ({ ...prev, [e.detail.api]: e.detail.status }));
    };
    window.addEventListener('api-status-change', handleStatusChange);
    return () => window.removeEventListener('api-status-change', handleStatusChange);
  }, []);

  return (
    <aside className="hidden md:flex flex-col w-60 px-4 py-6 border-r border-[var(--border-subtle)] h-screen sticky top-0 bg-[var(--bg-sidebar)] shrink-0">
      {/* Brand Header */}
      <div className="mb-8 px-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-[0_6px_18px_-6px_rgba(59,130,246,0.75)] shrink-0">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 16.5L9.5 11L13.5 14.5L20 7.5"
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15.5 7.5H20V12"
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <h1 className="text-[15px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                FinTrack
              </h1>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)]">
                AI
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">個人財富總覽</p>
          </div>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 space-y-1">
        <NavItem view="DASHBOARD" current={currentView} icon={LayoutGrid} label="總覽儀表板" onClick={onChangeView} />
        <NavItem view="ASSETS" current={currentView} icon={PieChart} label="資產管理" onClick={onChangeView} />
        <NavItem
          view="INVESTMENTS"
          current={currentView}
          icon={TrendingUp}
          label="股票投資"
          onClick={onChangeView}
          loading={isEnrichingInBackground}
        />
        <NavItem view="TRANSACTIONS" current={currentView} icon={ScrollText} label="收支記帳" onClick={onChangeView} />
        <NavItem view="BUDGET" current={currentView} icon={Target} label="預算與分析" onClick={onChangeView} />
        <NavItem view="RECURRING" current={currentView} icon={CalendarClock} label="固定收支" onClick={onChangeView} />
      </nav>

      {/* Utility Footer */}
      <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-1">
        <NavItem view="GUIDE" current={currentView} icon={ListTree} label="版本紀錄" onClick={onChangeView} />
        <NavItem view="SETTINGS" current={currentView} icon={Settings} label="系統設定" onClick={onChangeView} />

        <div className="mt-3 pt-3 px-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
              V{APP_VERSION}
            </span>
            <span
              className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]"
              title={apiStatus.finmind === 'online' ? 'FinMind API 連線正常' : 'FinMind API 連線失敗'}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  apiStatus.finmind === 'online' ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
              />
              FinMind
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? '切換為亮色主題' : '切換為深色主題'}
            title={theme === 'dark' ? '切換為亮色主題' : '切換為深色主題'}
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </div>
    </aside>
  );
};
