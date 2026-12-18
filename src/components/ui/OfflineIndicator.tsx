import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/usePWAInstall.ts';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-[calc(4.6rem+env(safe-area-inset-bottom))] left-3 right-3 z-30 mx-auto flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-lg border border-amber-400/40 bg-[#1B2332]/95 px-3 py-1.5 text-center text-[11px] font-medium text-amber-200 shadow-lg backdrop-blur-md sm:text-xs lg:bottom-5 lg:left-auto lg:right-5"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
      <span>Sin conexión · Datos locales disponibles</span>
    </div>
  );
};
