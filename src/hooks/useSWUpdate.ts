import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

interface SWUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  applyUpdate: () => void;
  dismiss: () => void;
}

export function useSWUpdate(): SWUpdateState {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!import.meta.env.PROD || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    let registration: ServiceWorkerRegistration | undefined;
    const refresh = () => {
      if (document.visibilityState === 'visible' && navigator.onLine)
        void registration?.update().catch(() => undefined);
    };
    const updateSW = registerSW({
      onRegisteredSW(_, reg) {
        registration = reg;
        refresh();
      },
      immediate: true,
      onOfflineReady() {
        setOfflineReady(true);
      },
      onNeedRefresh() {
        setNeedRefresh(true);
      },
    });
    setUpdateFn(() => updateSW);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return {
    needRefresh,
    offlineReady,
    applyUpdate: () => {
      if (updateFn) {
        void updateFn();
      } else {
        window.location.reload();
      }
    },
    dismiss: () => {
      setNeedRefresh(false);
      setOfflineReady(false);
    },
  };
}
