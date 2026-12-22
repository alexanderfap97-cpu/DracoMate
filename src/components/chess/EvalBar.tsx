import React from 'react';

export interface EvalBarProps {
  /** White-perspective centipawns (positive = White better) */
  cp: number | null;
  /** White-perspective mate in N (positive = White mates) */
  mateIn: number | null;
  orientation?: 'w' | 'b';
  layout?: 'vertical' | 'horizontal';
}

export function evalToWhiteSharePct(cp: number | null, mateIn: number | null): number {
  if (mateIn !== null) {
    return mateIn > 0 ? 97 : 3;
  }
  if (cp === null) return 50;
  // Logistic scaling matching familiar chess engine evaluation bars
  const clamped = Math.max(-1200, Math.min(1200, cp));
  const pct = 50 + (50 * (2 / (1 + Math.exp(-0.0038 * clamped)) - 1));
  return Math.max(4, Math.min(96, Math.round(pct * 10) / 10));
}

export function formatEvalScore(cp: number | null, mateIn: number | null): string {
  if (mateIn !== null) {
    return mateIn > 0 ? `M${mateIn}` : `-M${Math.abs(mateIn)}`;
  }
  if (cp === null) return '—';
  if(Math.abs(cp)>=10000)return cp>0?'Mate B':'Mate N';
  const val = cp / 100;
  return val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1);
}

export const EvalBar: React.FC<EvalBarProps> = ({
  cp,
  mateIn,
  orientation = 'w',
  layout = 'vertical',
}) => {
  const whitePct = evalToWhiteSharePct(cp, mateIn);
  const label = formatEvalScore(cp, mateIn);
  const whiteLeading = (mateIn !== null ? mateIn > 0 : (cp ?? 0) >= 0);

  if (layout === 'horizontal') {
    return (
      <div
        className="relative flex h-5 w-full overflow-hidden rounded-lg border border-white/10 bg-[#261F38]"
        role="meter"
        aria-label={`Evaluación del motor: ${label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(whitePct)}
      >
        <div
          className="h-full bg-[#F6F1FF] transition-all duration-300 ease-out"
          style={{width: `${whitePct}%`}}
        />
        <span
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold tabular-nums ${
            whiteLeading ? 'left-2 text-[#120F1D]' : 'right-2 text-[#F6F1FF]'
          }`}
        >
          {label}
        </span>
      </div>
    );
  }

  // Vertical bar aligned with board orientation
  const isFlipped = orientation === 'b';
  return (
    <div
      className="relative flex h-full min-h-[240px] w-6 shrink-0 overflow-hidden rounded-lg border border-white/12 bg-[#261F38]"
      role="meter"
      aria-label={`Evaluación del motor: ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePct)}
    >
      <div
        className="absolute left-0 right-0 bg-[#F6F1FF] transition-all duration-300 ease-out"
        style={
          isFlipped
            ? {top: 0, height: `${whitePct}%`}
            : {bottom: 0, height: `${whitePct}%`}
        }
      />
      <span
        className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 font-mono text-[9px] font-bold leading-none tabular-nums ${
          whiteLeading
            ? `${isFlipped ? 'top-1.5' : 'bottom-1.5'} text-[#120F1D]`
            : `${isFlipped ? 'bottom-1.5' : 'top-1.5'} text-[#F6F1FF]`
        }`}
      >
        {label}
      </span>
    </div>
  );
};
