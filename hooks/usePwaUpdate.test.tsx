import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { usePwaUpdate } from './usePwaUpdate';

const mockUpdateSW = vi.fn().mockResolvedValue(undefined);
let capturedCallbacks: {
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, reg?: { update: () => Promise<void> }) => void;
} = {};

vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn((opts: typeof capturedCallbacks) => {
    capturedCallbacks = opts;
    return mockUpdateSW;
  }),
}));

describe('usePwaUpdate', () => {
  beforeEach(() => {
    capturedCallbacks = {};
    mockUpdateSW.mockClear();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {},
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes needRefresh when SW detects a new version and triggers updateSW(true) on applyUpdate', async () => {
    const { result } = renderHook(() => usePwaUpdate());
    expect(result.current.needRefresh).toBe(false);

    await waitFor(() => {
      expect(typeof capturedCallbacks.onNeedRefresh).toBe('function');
    });

    act(() => {
      capturedCallbacks.onNeedRefresh?.();
    });
    expect(result.current.needRefresh).toBe(true);

    await act(async () => {
      await result.current.applyUpdate();
    });
    expect(mockUpdateSW).toHaveBeenCalledWith(true);
    expect(result.current.needRefresh).toBe(false);
  });

  it('triggers registration.update() when tab becomes visible', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    renderHook(() => usePwaUpdate());

    await waitFor(() => {
      expect(typeof capturedCallbacks.onRegisteredSW).toBe('function');
    });

    act(() => {
      capturedCallbacks.onRegisteredSW?.('/sw.js', { update: updateMock });
    });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(updateMock).toHaveBeenCalledTimes(1);
  });
});
