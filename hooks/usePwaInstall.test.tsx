import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detectIosSafari, usePwaInstall } from './usePwaInstall';
import { STORAGE_KEYS } from '../constants';

function setMatchMediaStandalone(standalone: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(display-mode: standalone)' ? standalone : false,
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

describe('usePwaInstall', () => {
  beforeEach(() => {
    localStorage.clear();
    setMatchMediaStandalone(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('captures beforeinstallprompt and triggers native install prompt', async () => {
    const { result } = renderHook(() => usePwaInstall());
    expect(result.current.canPromptInstall).toBe(false);
    expect(result.current.isStandalone).toBe(false);

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    event.prompt = promptMock;
    event.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    act(() => {
      window.dispatchEvent(event);
    });

    expect(result.current.canPromptInstall).toBe(true);

    let outcome: string = '';
    await act(async () => {
      outcome = await result.current.promptInstall();
    });

    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('accepted');
    expect(result.current.canPromptInstall).toBe(false);
  });

  it('hides install affordance when already running in standalone mode', () => {
    setMatchMediaStandalone(true);
    const { result } = renderHook(() => usePwaInstall());
    expect(result.current.isStandalone).toBe(true);
    expect(result.current.canPromptInstall).toBe(false);
    expect(result.current.isIosSafari).toBe(false);
  });

  it('persists dismissal in localStorage under DEVICE_STORAGE_KEYS', () => {
    const { result } = renderHook(() => usePwaInstall());
    expect(result.current.isDismissed).toBe(false);

    act(() => {
      result.current.dismiss();
    });

    expect(result.current.isDismissed).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.PWA_INSTALL_DISMISSED)).toBe('1');
  });

  it('detects iOS Safari accurately and excludes Chrome/Firefox on iOS', () => {
    const iosSafariUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const iosChromeUa =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0.6312.52 Mobile/15E148 Safari/604.1';
    const androidChromeUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36';

    expect(detectIosSafari(iosSafariUa, 5)).toBe(true);
    expect(detectIosSafari(iosChromeUa, 5)).toBe(false);
    expect(detectIosSafari(androidChromeUa, 5)).toBe(false);
  });
});
