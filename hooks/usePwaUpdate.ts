import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export type ManualUpdateCheckResult = 'update-available' | 'up-to-date' | 'unsupported' | 'error';

export interface PwaUpdateState {
  needRefresh: boolean;
  isChecking: boolean;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
  checkForUpdate: () => Promise<ManualUpdateCheckResult>;
}

export function usePwaUpdate(): PwaUpdateState {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const updateFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const waitingReloadRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (cancelled) return;
      if (waitingReloadRef.current) {
        waitingReloadRef.current = false;
        window.location.reload();
        return;
      }
      if (hadController) {
        setNeedRefresh(true);
      }
    };

    navigator.serviceWorker.addEventListener?.('controllerchange', handleControllerChange);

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
          registrationRef.current = registration;

          if (registration.waiting) {
            setNeedRefresh(true);
          }

          registration.addEventListener?.('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener?.('statechange', () => {
              if (!cancelled && installing.state === 'installed' && navigator.serviceWorker.controller) {
                setNeedRefresh(true);
              }
            });
          });

          const triggerUpdate = () => {
            void registration.update().catch(() => {
              // ignore offline/transient check errors
            });
          };

          // 註冊完成即主動檢查一次更新，不依賴瀏覽器 24 小時排程
          triggerUpdate();

          intervalId = setInterval(triggerUpdate, UPDATE_CHECK_INTERVAL_MS);
          visibilityHandler = () => {
            if (document.visibilityState === 'visible') {
              triggerUpdate();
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
      navigator.serviceWorker.removeEventListener?.('controllerchange', handleControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    setNeedRefresh(false);
    const reg = registrationRef.current;
    if (reg?.waiting) {
      waitingReloadRef.current = true;
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      // fallback reload if controllerchange does not fire quickly
      setTimeout(() => {
        if (waitingReloadRef.current && typeof window !== 'undefined') {
          waitingReloadRef.current = false;
          window.location.reload();
        }
      }, 1500);
      return;
    }
    if (updateFnRef.current) {
      await updateFnRef.current(true);
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setNeedRefresh(false);
  }, []);

  const checkForUpdate = useCallback(async (): Promise<ManualUpdateCheckResult> => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return 'unsupported';
    }
    setIsChecking(true);
    try {
      let reg = registrationRef.current;
      if (!reg && typeof navigator.serviceWorker.getRegistration === 'function') {
        reg = (await navigator.serviceWorker.getRegistration()) ?? null;
        if (reg) registrationRef.current = reg;
      }
      if (!reg) {
        return 'unsupported';
      }
      await reg.update();
      if (reg.waiting || reg.installing) {
        setNeedRefresh(true);
        return 'update-available';
      }
      return 'up-to-date';
    } catch {
      return 'error';
    } finally {
      setIsChecking(false);
    }
  }, []);

  return { needRefresh, isChecking, applyUpdate, dismissUpdate, checkForUpdate };
}
