import React from 'react';
import {REVIEW_CATEGORIES, summarizeReview, REVIEW_VERSION} from '../../services/gameReview.ts';
import type {SavedGameRecord, MoveClassification} from '../../types/index.ts';
interface Props {game:SavedGameRecord; onCategory:(category:MoveClassification,color:'w'|'b')=>void; total:number;}
export function GameReviewSummary({game,onCategory,total}:Props){
 const moves=game.analyzedMoves??[];
 const white=summarizeReview(moves,'w'), black=summarizeReview(moves,'b');
 if(!moves.some(m=>m.reviewVersion===REVIEW_VERSION))return <section className="rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] p-4"><h2 className="font-semibold text-[#E6EBF5]">Informe de partida</h2><p className="mt-1 text-xs text-[#98A4BA]">Ejecuta la revisión del motor para calcular la precisión y el desglose de ambos colores.</p></section>;
 const result=game.result;
 return <section aria-label="Informe de partida" className="overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] p-4">
  <div className="flex justify-between items-center gap-2"><h2 className="font-display-serif text-lg font-bold text-[#E6EBF5]">Informe de partida</h2><span className="font-mono text-xs text-[#D4AF37]">{result}</span></div>
  <div className="mt-3 grid grid-cols-2 gap-2">{([{name:'Blancas',s:white,light:true},{name:'Negras',s:black,light:false}]).map(({name,s,light})=><div key={name} className={`rounded-xl border p-3 ${light?'border-white/20 bg-[#E6EBF5] text-[#10141D]':'border-white/15 bg-[#10141D] text-[#E6EBF5]'}`}><p className="text-xs font-semibold opacity-75">{name}</p><p className="mt-1 text-2xl font-bold tabular-nums">{s.accuracy===null?'—':`${s.accuracy.toFixed(1)}%`}</p><p className="text-[11px] opacity-75">Precisión · {s.analyzed} jugadas</p></div>)}</div>
  <div className="mt-4 grid grid-cols-[3rem_1fr_3rem] gap-x-2 gap-y-1 items-center text-xs">{REVIEW_CATEGORIES.map(c=><React.Fragment key={c.id}><button type="button" disabled={!white.counts[c.id]} title={`Ver primera ${c.label.toLowerCase()} de blancas`} onClick={()=>onCategory(c.id,'w')} className="rounded-lg p-1.5 text-center font-mono hover:bg-white/10 disabled:opacity-50" style={{color:c.color}}>{white.counts[c.id]}</button><div className="flex items-center gap-2" style={{color:c.color}}><span className="inline-flex w-6 h-6 items-center justify-center rounded-md border font-bold" aria-hidden="true">{c.symbol}</span><span>{c.label}</span></div><button type="button" disabled={!black.counts[c.id]} title={`Ver primera ${c.label.toLowerCase()} de negras`} onClick={()=>onCategory(c.id,'b')} className="rounded-lg p-1.5 text-center font-mono hover:bg-white/10 disabled:opacity-50" style={{color:c.color}}>{black.counts[c.id]}</button></React.Fragment>)}</div>
  <p className="mt-3 border-t border-white/10 pt-2 text-[11px] leading-relaxed text-[#98A4BA]">{white.analyzed+black.analyzed}/{total} jugadas revisadas. Precisión educativa propia de DracoMate basada en la pérdida de probabilidad estimada de victoria con Stockfish 19; no equivale a Chess.com. «Teoría» usa un repertorio local limitado; las jugadas brillantes son sacrificios que cumplen criterios conservadores del motor.</p>
 </section>;
}
