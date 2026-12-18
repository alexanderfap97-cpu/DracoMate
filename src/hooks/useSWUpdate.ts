import {useEffect, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';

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
    if (
      !import.meta.env.PROD ||
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }
    const updateSW = registerSW({
      immediate: true,
      onOfflineReady() {
        setOfflineReady(true);
      },
      onNeedRefresh() {
        setNeedRefresh(true);
      },
    });
    setUpdateFn(() => updateSW);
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
