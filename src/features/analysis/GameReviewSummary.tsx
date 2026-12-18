import React from 'react';
import {REVIEW_CATEGORIES, summarizeReview, REVIEW_VERSION} from '../../services/gameReview.ts';
import type {SavedGameRecord, MoveClassification} from '../../types/index.ts';

interface Props {
  game:SavedGameRecord;
  onCategory:(category:MoveClassification,color:'w'|'b')=>void;
  total:number;
}

export function GameReviewSummary({game,onCategory,total}:Props){
  const moves=game.analyzedMoves??[];
  const white=summarizeReview(moves,'w'), black=summarizeReview(moves,'b');
  if(!moves.some(m=>m.reviewVersion===REVIEW_VERSION))return (
    <section className="rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] p-4">
      <h2 className="font-sans font-semibold text-[#E6EBF5]">Informe de partida</h2>
      <p className="mt-1 text-sm text-[#B0BBD0]">Ejecuta la revisión para conocer la precisión y las jugadas clave de cada jugador.</p>
    </section>
  );
  const sides=[{name:'Blancas',summary:white,color:'w',bg:'#E6EBF5'},{name:'Negras',summary:black,color:'b',bg:'#121824'}] as const;
  return (
    <section aria-label="Informe de partida" className="min-w-0 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display-serif text-xl font-bold text-[#E6EBF5]">Informe de partida</h2>
        <span className="rounded-lg border border-[#D4AF37]/25 bg-[#D4AF37]/10 px-2.5 py-1 font-mono text-sm font-semibold text-[#D4AF37]">{game.result}</span>
      </div>
      <div className="mt-4 grid min-w-0 grid-cols-2 gap-2.5">
        {sides.map(({name,summary,color,bg})=><div key={name} className={`min-w-0 rounded-xl border p-3 ${color==='w'?'border-white/20 text-[#10141D]':'border-white/15 text-[#E6EBF5]'}`} style={{background:bg}}>
          <div className="flex items-center gap-1.5 text-xs font-semibold"><span className={`h-3 w-3 rounded-full border ${color==='w'?'border-[#A1A9B9] bg-white':'border-[#8B97AA] bg-[#10141D]'}`}/>{name}</div>
          <p className="mt-1 text-[clamp(1.35rem,3.5vw,2rem)] font-bold leading-tight tabular-nums">{summary.accuracy===null?'—':`${summary.accuracy.toFixed(1)}%`}</p>
          <p className="text-xs opacity-80">Precisión · {summary.analyzed} jugadas</p>
          <div aria-hidden="true" className={`mt-2 h-1.5 overflow-hidden rounded-full ${color==='w'?'bg-[#10141D]/15':'bg-white/10'}`}>
            <div className="h-full rounded-full bg-[#35B978]" style={{width:`${summary.accuracy??0}%`}}/>
          </div>
        </div>)}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs font-medium text-[#B0BBD0]"><span>Blancas</span><span>Clasificación</span><span>Negras</span></div>
      <div className="mt-1 overflow-hidden rounded-xl border border-white/8 bg-[#151B27]">
        {REVIEW_CATEGORIES.map(c=><div key={c.id} className="grid min-h-[42px] grid-cols-[42px_minmax(0,1fr)_42px] items-center gap-1 border-b border-white/5 px-1 last:border-b-0">
          <button type="button" disabled={!white.counts[c.id]} aria-label={`Ver ${c.label.toLowerCase()} de blancas (${white.counts[c.id]})`} onClick={()=>onCategory(c.id,'w')} className="min-h-[42px] rounded-lg text-center font-mono text-sm font-semibold tabular-nums hover:bg-white/10 disabled:opacity-40" style={{color:c.color}}>{white.counts[c.id]}</button>
          <div className="flex min-w-0 items-center gap-2" style={{color:c.color}}><span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current text-[11px] font-bold" aria-hidden="true">{c.symbol}</span><span className="min-w-0 text-xs font-medium leading-snug sm:text-[13px]">{c.label}</span></div>
          <button type="button" disabled={!black.counts[c.id]} aria-label={`Ver ${c.label.toLowerCase()} de negras (${black.counts[c.id]})`} onClick={()=>onCategory(c.id,'b')} className="min-h-[42px] rounded-lg text-center font-mono text-sm font-semibold tabular-nums hover:bg-white/10 disabled:opacity-40" style={{color:c.color}}>{black.counts[c.id]}</button>
        </div>)}
      </div>
      <p className="mt-3 text-xs text-[#B0BBD0]">{white.analyzed+black.analyzed}/{total} jugadas revisadas. Pulsa un número para explorar esa categoría.</p>
      <details className="mt-2 rounded-lg border border-white/10 bg-[#151B27] px-3">
        <summary className="cursor-pointer py-2.5 text-xs font-medium text-[#D4AF37]">Cómo se calcula la precisión</summary>
        <p className="pb-3 text-xs leading-relaxed text-[#B0BBD0]">Métrica educativa de DracoMate basada en la pérdida de probabilidad estimada de victoria con Stockfish 19, no equivalente a Chess.com. La teoría utiliza un repertorio local limitado. Los sacrificios brillantes cumplen criterios conservadores del motor.</p>
      </details>
    </section>
  );
}
