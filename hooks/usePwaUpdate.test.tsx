import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { usePwaUpdate } from './usePwaUpdate';

const mockUpdateSW = vi.fn().mockResolvedValue(undefined);
let capturedCallbacks: {
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, reg?: any) => void;
} = {};

vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn((opts: typeof capturedCallbacks) => {
    capturedCallbacks = opts;
    return mockUpdateSW;
  }),
}));

describe('usePwaUpdate', () => {
  let controllerChangeListeners: Array<() => void> = [];

  beforeEach(() => {
    capturedCallbacks = {};
    controllerChangeListeners = [];
    mockUpdateSW.mockClear();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: {},
        addEventListener: vi.fn((event: string, cb: () => void) => {
          if (event === 'controllerchange') controllerChangeListeners.push(cb);
        }),
        removeEventListener: vi.fn(),
        getRegistration: vi.fn().mockResolvedValue(null),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls registration.update() immediately on registration and on visibilitychange', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    renderHook(() => usePwaUpdate());

    await waitFor(() => {
      expect(typeof capturedCallbacks.onRegisteredSW).toBe('function');
    });

    act(() => {
      capturedCallbacks.onRegisteredSW?.('/sw.js', {
        update: updateMock,
        addEventListener: vi.fn(),
      });
    });

    // Immediate check on register
    expect(updateMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(updateMock).toHaveBeenCalledTimes(2);
  });

  it('surfaces needRefresh on controllerchange when a previous controller existed', async () => {
    const { result } = renderHook(() => usePwaUpdate());
    expect(result.current.needRefresh).toBe(false);

    act(() => {
      controllerChangeListeners.forEach(fn => fn());
    });

    expect(result.current.needRefresh).toBe(true);
  });

  it('supports manual checkForUpdate returning up-to-date or update-available', async () => {
    const updateMock = vi.fn().mockResolvedValue(undefined);
    const reg: any = {
      update: updateMock,
      waiting: null,
      installing: null,
      addEventListener: vi.fn(),
    };
    const { result } = renderHook(() => usePwaUpdate());

    await waitFor(() => {
      expect(typeof capturedCallbacks.onRegisteredSW).toBe('function');
    });

    act(() => {
      capturedCallbacks.onRegisteredSW?.('/sw.js', reg);
    });

    let status = '';
    await act(async () => {
      status = await result.current.checkForUpdate();
    });
    expect(status).toBe('up-to-date');

    reg.waiting = { postMessage: vi.fn() };
    await act(async () => {
      status = await result.current.checkForUpdate();
    });
    expect(status).toBe('update-available');
    expect(result.current.needRefresh).toBe(true);
  });
});
