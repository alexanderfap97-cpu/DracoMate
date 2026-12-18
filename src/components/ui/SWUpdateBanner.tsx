import React from 'react';
import {CheckCircle2, RefreshCw, X} from 'lucide-react';
import {useSWUpdate} from '../../hooks/useSWUpdate.ts';

interface SWUpdateBannerProps {
  /** Avoid interrupting an active game or lesson with auto-reload hints */
  busy?: boolean;
}

export const SWUpdateBanner: React.FC<SWUpdateBannerProps> = ({busy = false}) => {
  const {needRefresh, offlineReady, applyUpdate, dismiss} = useSWUpdate();

  if (!needRefresh && !offlineReady) return null;
  if (busy && !needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.6rem+env(safe-area-inset-bottom))] left-3 right-3 z-40 mx-auto flex max-w-md items-center justify-between gap-2.5 rounded-xl border border-[#D4AF37]/35 bg-[#1B2332]/96 px-3.5 py-2.5 text-xs text-[#E6EBF5] shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md lg:bottom-5 lg:left-auto lg:right-5 lg:top-auto"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {needRefresh ? (
          <RefreshCw className="h-4 w-4 shrink-0 text-[#D4AF37]" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#35C98A]" />
        )}
        <span className="min-w-0 leading-snug">
          {needRefresh
            ? busy
              ? 'Nueva versión lista. Actualiza al terminar.'
              : 'Nueva versión de DracoMate disponible.'
            : 'Aplicación lista para usar sin conexión.'}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {needRefresh && (
          <button
            type="button"
            onClick={applyUpdate}
            disabled={busy}
            className="min-h-[36px] whitespace-nowrap rounded-lg bg-[#D4AF37] px-3 text-[11px] font-semibold text-[#10141D] hover:bg-[#E8C95F] disabled:opacity-50"
          >
            Actualizar
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar aviso"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#98A4BA] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
