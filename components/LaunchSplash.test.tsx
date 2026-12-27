import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LaunchSplash, resetColdLaunchSplashForTest } from './LaunchSplash';

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' ? matches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('LaunchSplash', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetColdLaunchSplashForTest();
    mockReducedMotion(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('plays once on cold start, fades out smoothly within 0.6–1.0s, and does not replay on remount', () => {
    const { unmount } = render(<LaunchSplash isReady={true} theme="dark" />);

    const splash = screen.getByTestId('launch-splash');
    expect(splash).toHaveAttribute('data-phase', 'visible');

    // Before minimum beat (560ms), still visible
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByTestId('launch-splash')).toHaveAttribute('data-phase', 'visible');

    // After minimum beat (560ms), begins fading out (non-blocking)
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByTestId('launch-splash')).toHaveAttribute('data-phase', 'fading');

    // After fade-out (240ms -> total 800ms), unmounts cleanly
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByTestId('launch-splash')).not.toBeInTheDocument();

    // Remounting in the same session does not replay
    unmount();
    render(<LaunchSplash isReady={true} theme="dark" />);
    expect(screen.queryByTestId('launch-splash')).not.toBeInTheDocument();
  });

  it('skips animation completely when prefers-reduced-motion is enabled', () => {
    mockReducedMotion(true);
    render(<LaunchSplash isReady={true} theme="warm" />);
    expect(screen.queryByTestId('launch-splash')).not.toBeInTheDocument();
  });

  it('never blocks indefinitely if data takes longer to load', () => {
    render(<LaunchSplash isReady={false} theme="warm" />);
    expect(screen.getByTestId('launch-splash')).toHaveAttribute('data-phase', 'visible');

    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(screen.getByTestId('launch-splash')).toHaveAttribute('data-phase', 'fading');

    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.queryByTestId('launch-splash')).not.toBeInTheDocument();
  });
});
