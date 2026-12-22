import React, {useState} from 'react';
import {Download, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#D4B4FF] text-[#120F1D] font-semibold transition hover:bg-[#E7D1FF] ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-[#261F38] px-3 py-1.5 text-xs font-medium text-[#F6F1FF] transition hover:border-[#D4B4FF]/50"
        >
          <Smartphone className="h-4 w-4 shrink-0 text-[#D4B4FF]" />
          Instalar en iOS
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-xl border border-[#D4B4FF]/30 bg-[#261F38] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-[#F6F1FF]">
                  Instalar DracoMate en iPhone o iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar instrucciones"
                  className="rounded-lg p-1 text-[#B8ADCA] hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#F6F1FF]/90">
                <li>1. Pulsa el botón <strong>Compartir</strong> en Safari.</li>
                <li>2. Desliza y selecciona <strong>Añadir a pantalla de inicio</strong>.</li>
                <li>3. Confirma con <strong>Añadir</strong> para usar DracoMate offline.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full rounded-lg bg-[#D4B4FF] text-sm font-semibold text-[#120F1D]"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
