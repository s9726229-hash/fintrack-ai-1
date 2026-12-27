import React from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { FinTrackLogo } from './FinTrackLogo';
import type { PwaInstallState } from '../hooks/usePwaInstall';

interface PwaInstallBannerProps {
  install: PwaInstallState;
}

/**
 * Low-key install prompt shown on Dashboard when the app is not yet installed (standalone)
 * and the user has not dismissed it. Supports native beforeinstallprompt and iOS Safari guide.
 */
export const PwaInstallBanner: React.FC<PwaInstallBannerProps> = ({ install }) => {
  if (install.isStandalone || install.isDismissed) return null;
  if (!install.canPromptInstall && !install.isIosSafari) return null;

  if (install.canPromptInstall) {
    return (
      <div
        role="region"
        aria-label="安裝 FinTrack 應用程式"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex items-center gap-2.5"
      >
        <FinTrackLogo size={28} className="shrink-0 rounded-lg ring-1 ring-[var(--accent-border)]/60" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
            安裝 FinTrack 到主畫面
          </p>
          <p className="text-[11px] text-[var(--text-muted)] truncate">
            全螢幕開啟、離線也能快速記帳
          </p>
        </div>
        <button
          type="button"
          onClick={() => void install.promptInstall()}
          className="shrink-0 min-h-[34px] px-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-text)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--accent-border)]/30 transition-colors whitespace-nowrap"
        >
          <Download size={13} />
          <span>安裝</span>
        </button>
        <button
          type="button"
          onClick={install.dismiss}
          aria-label="關閉安裝提示"
          className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  // iOS Safari visual guide (no native beforeinstallprompt API)
  return (
    <div
      role="region"
      aria-label="加入主畫面引導"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 space-y-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <FinTrackLogo size={26} className="shrink-0 rounded-lg ring-1 ring-[var(--accent-border)]/60" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              將 FinTrack 加入主畫面
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              像原生 App 一樣全螢幕開啟
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={install.dismiss}
          aria-label="關閉加入主畫面引導"
          className="shrink-0 w-8 h-8 -mt-1 -mr-1 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
        >
          <X size={14} />
        </button>
      </div>
      <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] bg-[var(--bg-elevated)] rounded-xl px-3 py-2 flex-wrap">
        <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
          <Share size={13} className="text-[var(--accent-text)] shrink-0" />
          1. 點底部「分享」
        </span>
        <span className="text-[var(--text-muted)]">→</span>
        <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
          <PlusSquare size={13} className="text-[var(--accent-text)] shrink-0" />
          2. 選「加入主畫面」
        </span>
      </div>
    </div>
  );
};
