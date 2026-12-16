import React from 'react';
import { ViewState } from '../../types';
import { Theme } from '../../hooks/useTheme';
import { Settings, ListTree, Moon, Sun } from 'lucide-react';

interface MobileHeaderProps {
  onChangeView: (view: ViewState) => void;
  theme: Theme;
  onToggleTheme: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({ onChangeView, theme, onToggleTheme }) => {
  return (
    <header className="md:hidden h-14 bg-[var(--bg-sidebar)]/85 backdrop-blur-xl border-b border-[var(--border-subtle)] flex items-center justify-between px-4 z-20 shrink-0 sticky top-0">
      <div className="font-bold text-base tracking-tight flex items-center gap-2 text-[var(--text-primary)]">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 16.5L9.5 11L13.5 14.5L20 7.5"
              stroke="white"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.5 7.5H20V12"
              stroke="white"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <span>FinTrack</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-text)]">
          AI
        </span>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          title={theme === 'dark' ? '切換為亮色主題' : '切換為深色主題'}
          aria-label={theme === 'dark' ? '切換為亮色主題' : '切換為深色主題'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          type="button"
          onClick={() => onChangeView('GUIDE')}
          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          title="版本紀錄"
          aria-label="版本紀錄"
        >
          <ListTree size={19} />
        </button>
        <button
          type="button"
          onClick={() => onChangeView('SETTINGS')}
          className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
          title="系統設定"
          aria-label="系統設定"
        >
          <Settings size={19} />
        </button>
      </div>
    </header>
  );
};
