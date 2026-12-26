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
      className={`group relative flex items-center justify-between w-full min-h-[44px] px-3 py-2.5 rounded-xl text-sm transition-all duration-150 ${
        isActive
          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] font-medium'
      }`}
    >
      <div className="flex items-center gap-3">
        <Icon
          size={18}
          strokeWidth={isActive ? 2.2 : 1.75}
          className={
            isActive
              ? 'text-[var(--text-primary)]'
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
      <div className="mb-7 px-2 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center shrink-0">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 16.5L9.5 11L13.5 14.5L20 7.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 7.5H20V12"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="leading-tight">
          <h1 className="text-[15px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
            FinTrack
          </h1>
          <p className="text-[11px] text-[var(--text-muted)]">個人財務管理</p>
        </div>
      </div>

      {/* Primary Navigation (aligned with Mobile 5-tab IA) */}
      <nav className="flex-1 space-y-6">
        <div className="space-y-1">
          <NavItem view="DASHBOARD" current={currentView} icon={LayoutGrid} label="總覽" onClick={onChangeView} />
          <NavItem view="ASSETS" current={currentView} icon={PieChart} label="資產" onClick={onChangeView} />
          <NavItem
            view="INVESTMENTS"
            current={currentView}
            icon={TrendingUp}
            label="股票"
            onClick={onChangeView}
            loading={isEnrichingInBackground}
          />
          <NavItem view="TRANSACTIONS" current={currentView} icon={ScrollText} label="記帳" onClick={onChangeView} />
        </div>

        <div className="space-y-1">
          <div className="px-3 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] mb-1">
            更多
          </div>
          <NavItem view="RECURRING" current={currentView} icon={CalendarClock} label="固定收支" onClick={onChangeView} />
          <NavItem view="BUDGET" current={currentView} icon={Target} label="預算管理" onClick={onChangeView} />
          <NavItem view="SETTINGS" current={currentView} icon={Settings} label="系統設定" onClick={onChangeView} />
          <NavItem view="GUIDE" current={currentView} icon={ListTree} label="版本指南" onClick={onChangeView} />
        </div>
      </nav>

      {/* Utility Footer */}
      <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] px-2 flex items-center justify-between gap-2">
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
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </div>
    </aside>
  );
};
