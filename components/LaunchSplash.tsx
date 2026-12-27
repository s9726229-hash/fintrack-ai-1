import React, { useEffect, useState } from 'react';
import { FinTrackLogo } from './FinTrackLogo';
import type { Theme } from '../hooks/useTheme';

const MIN_VISIBLE_MS = 560;
const MAX_WAIT_MS = 720;
const FADE_OUT_MS = 240;

let hasPlayedColdLaunch = false;

export function resetColdLaunchSplashForTest(): void {
  hasPlayedColdLaunch = false;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface LaunchSplashProps {
  /** Signals that initial app data / recovery check is ready so the splash can fade out promptly. */
  isReady: boolean;
  theme: Theme;
}

export const LaunchSplash: React.FC<LaunchSplashProps> = ({ isReady, theme }) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>(() => {
    if (hasPlayedColdLaunch || prefersReducedMotion()) {
      hasPlayedColdLaunch = true;
      return 'done';
    }
    return 'visible';
  });

  const [minElapsed, setMinElapsed] = useState(false);

  // Track minimum visual beat and hard upper cap so animation stays within 0.6–1.0s
  useEffect(() => {
    if (phase !== 'visible') return;
    const minTimer = setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS);
    const maxTimer = setTimeout(() => {
      hasPlayedColdLaunch = true;
      setPhase('fading');
    }, MAX_WAIT_MS);
    return () => {
      clearTimeout(minTimer);
      clearTimeout(maxTimer);
    };
  }, [phase]);

  // As soon as data is ready AND minimum beat has passed, begin smooth fade-out
  useEffect(() => {
    if (phase === 'visible' && isReady && minElapsed) {
      hasPlayedColdLaunch = true;
      setPhase('fading');
    }
  }, [phase, isReady, minElapsed]);

  // Unmount cleanly after fade-out completes
  useEffect(() => {
    if (phase !== 'fading') return;
    const doneTimer = setTimeout(() => {
      hasPlayedColdLaunch = true;
      setPhase('done');
    }, FADE_OUT_MS);
    return () => clearTimeout(doneTimer);
  }, [phase]);

  if (phase === 'done') return null;

  const isFading = phase === 'fading';
  const haloBackground =
    theme === 'warm'
      ? 'radial-gradient(circle, rgba(154, 122, 58, 0.20) 0%, rgba(154, 122, 58, 0) 70%)'
      : 'radial-gradient(circle, rgba(200, 169, 106, 0.24) 0%, rgba(200, 169, 106, 0) 70%)';

  return (
    <div
      data-testid="launch-splash"
      data-phase={phase}
      aria-hidden="true"
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-[var(--bg-canvas)] select-none transition-all duration-[240ms] ease-out ${
        isFading ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="relative flex flex-col items-center justify-center px-6">
        {/* Soft muted-gold expanding halo */}
        <div
          className="ft-splash-halo pointer-events-none absolute -top-10 h-44 w-44 rounded-full"
          style={{ background: haloBackground }}
        />

        {/* Shared brand emblem tile */}
        <div className="ft-splash-icon relative rounded-[22px] p-0.5 shadow-2xl ring-1 ring-[var(--accent-border)]">
          <FinTrackLogo size={84} framed animated className="block rounded-[20px]" />
        </div>

        {/* Minimal brand wordmark */}
        <div className="ft-splash-wordmark mt-5 flex flex-col items-center gap-1 text-center">
          <span className="text-lg font-bold tracking-[0.06em] text-[var(--text-primary)]">
            FinTrack
          </span>
          <span className="text-[11px] tracking-[0.14em] text-[var(--text-muted)]">
            個人財務管理
          </span>
        </div>
      </div>
    </div>
  );
};
