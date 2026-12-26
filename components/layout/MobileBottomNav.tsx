import React, { useState } from 'react';
import { ViewState } from '../../types';
import {
  LayoutGrid,
  PieChart,
  ScrollText,
  TrendingUp,
  MoreHorizontal,
  CalendarClock,
  Target,
  Settings,
  ListTree,
  X,
  ChevronRight,
} from 'lucide-react';

interface MobileBottomNavProps {
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
}

const MORE_VIEWS: ViewState[] = ['RECURRING', 'BUDGET', 'SETTINGS', 'GUIDE'];

const NavItemMobile = ({
  isActive,
  icon: Icon,
  label,
  onClick,
}: {
  isActive: boolean;
  icon: any;
  label: string;
  onClick: () => void;
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      className={`flex flex-col items-center justify-center gap-1 w-full min-h-[48px] transition-all active:scale-95 ${
        isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
      }`}
    >
      <div className={`px-3 py-1 rounded-full transition-colors ${isActive ? 'bg-[var(--accent-soft)]' : ''}`}>
        <Icon size={19} strokeWidth={isActive ? 2.2 : 1.75} />
      </div>
      <span className={`text-[10px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>{label}</span>
    </button>
  );
};

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentView, onChangeView }) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const isMoreActive = MORE_VIEWS.includes(currentView);

  const navigate = (view: ViewState) => {
    setMoreOpen(false);
    onChangeView(view);
  };

  return (
    <>
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-[55] bg-black/60 backdrop-blur-sm flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[var(--bg-surface)] border-t border-[var(--border-strong)] rounded-t-3xl p-5 pb-safe animate-fade-in"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-[var(--text-primary)]">更多功能</span>
              <button
                type="button"
                aria-label="關閉更多選單"
                onClick={() => setMoreOpen(false)}
                className="w-11 h-11 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {[
                { view: 'RECURRING' as ViewState, label: '固定收支', desc: '房貸、訂閱與定期扣款', icon: CalendarClock },
                { view: 'BUDGET' as ViewState, label: '預算管理', desc: '每月分類上限與檢視', icon: Target },
                { view: 'SETTINGS' as ViewState, label: '系統設定', desc: '備份還原、NAS 同步與發票', icon: Settings },
                { view: 'GUIDE' as ViewState, label: '版本指南', desc: '更新紀錄與使用說明', icon: ListTree },
              ].map(item => {
                const active = currentView === item.view;
                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => navigate(item.view)}
                    className={`w-full min-h-[56px] flex items-center justify-between gap-3 py-3 px-2 rounded-xl transition-colors ${
                      active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
                        <item.icon size={17} />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)]">{item.label}</div>
                        <div className="text-xs text-[var(--text-secondary)] truncate">{item.desc}</div>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-[var(--text-muted)] shrink-0" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="行動版主導覽"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--bg-sidebar)]/92 backdrop-blur-xl border-t border-[var(--border-subtle)] pb-safe z-50"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          <NavItemMobile
            isActive={currentView === 'DASHBOARD'}
            icon={LayoutGrid}
            label="總覽"
            onClick={() => navigate('DASHBOARD')}
          />
          <NavItemMobile
            isActive={currentView === 'ASSETS'}
            icon={PieChart}
            label="資產"
            onClick={() => navigate('ASSETS')}
          />
          <NavItemMobile
            isActive={currentView === 'INVESTMENTS'}
            icon={TrendingUp}
            label="股票"
            onClick={() => navigate('INVESTMENTS')}
          />
          <NavItemMobile
            isActive={currentView === 'TRANSACTIONS'}
            icon={ScrollText}
            label="記帳"
            onClick={() => navigate('TRANSACTIONS')}
          />
          <NavItemMobile
            isActive={isMoreActive || moreOpen}
            icon={MoreHorizontal}
            label="更多"
            onClick={() => setMoreOpen(prev => !prev)}
          />
        </div>
      </nav>
    </>
  );
};
