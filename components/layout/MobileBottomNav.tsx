import React from 'react';
import { ViewState } from '../../types';
import { LayoutGrid, PieChart, ScrollText, CalendarClock, Target, TrendingUp } from 'lucide-react';

interface MobileBottomNavProps {
  currentView: ViewState;
  onChangeView: (view: ViewState) => void;
}

const NavItemMobile = ({
  view,
  current,
  icon: Icon,
  label,
  onClick,
}: {
  view: ViewState;
  current: ViewState;
  icon: any;
  label: string;
  onClick: (v: ViewState) => void;
}) => {
  const isActive = view === current;
  return (
    <button
      type="button"
      onClick={() => onClick(view)}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      className={`flex flex-col items-center justify-center gap-1 w-full h-full transition-all active:scale-95 ${
        isActive ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
      }`}
    >
      <div className={`px-2.5 py-1 rounded-full transition-colors ${isActive ? 'bg-[var(--accent-soft)]' : ''}`}>
        <Icon size={18} strokeWidth={isActive ? 2.3 : 1.8} />
      </div>
      <span className={`text-[10px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>{label}</span>
    </button>
  );
};

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentView, onChangeView }) => {
  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 bg-[var(--bg-sidebar)]/90 backdrop-blur-xl border-t border-[var(--border-subtle)] pb-safe z-50">
      <div className="grid grid-cols-6 h-16 px-1">
        <NavItemMobile view="DASHBOARD" current={currentView} icon={LayoutGrid} label="總覽" onClick={onChangeView} />
        <NavItemMobile view="ASSETS" current={currentView} icon={PieChart} label="資產" onClick={onChangeView} />
        <NavItemMobile view="INVESTMENTS" current={currentView} icon={TrendingUp} label="股票" onClick={onChangeView} />
        <NavItemMobile view="TRANSACTIONS" current={currentView} icon={ScrollText} label="記帳" onClick={onChangeView} />
        <NavItemMobile view="RECURRING" current={currentView} icon={CalendarClock} label="固定" onClick={onChangeView} />
        <NavItemMobile view="BUDGET" current={currentView} icon={Target} label="預算" onClick={onChangeView} />
      </div>
    </div>
  );
};
