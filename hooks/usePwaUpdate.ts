import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export interface PwaUpdateState {
  needRefresh: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export function usePwaUpdate(): PwaUpdateState {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;

    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          if (!cancelled) {
            setNeedRefresh(true);
          }
        },
        onRegisteredSW(_swUrl, registration) {
          if (!registration || cancelled) return;
          const checkForUpdate = () => {
            void registration.update().catch(() => {
              // ignore offline/transient check errors
            });
          };
          intervalId = setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
          visibilityHandler = () => {
            if (document.visibilityState === 'visible') {
              checkForUpdate();
            }
          };
          document.addEventListener('visibilitychange', visibilityHandler);
        },
      });
      updateFnRef.current = updateSW;
    } catch {
      // non-PWA or test environment
    }

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (visibilityHandler) {
        document.removeEventListener('visibilitychange', visibilityHandler);
      }
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    setNeedRefresh(false);
    if (updateFnRef.current) {
      await updateFnRef.current(true);
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  return { needRefresh, applyUpdate, dismissUpdate };
}
