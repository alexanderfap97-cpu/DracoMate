import {Brain,CalendarClock,Target,ArrowRight} from 'lucide-react';
import type {ReviewItemRecord,SkillProgress} from '../../types/index.ts';
import {learningFocus} from '../../services/learning.ts';
export function StudyPlan({skillStats,reviewQueue,onStart}:{skillStats:SkillProgress[];reviewQueue:ReviewItemRecord[];onStart:(mode:'adaptive'|'reviews')=>void}){
 const focus=learningFocus(skillStats,reviewQueue);
 const evidence=skillStats.reduce((sum,s)=>sum+Object.keys(s.evidence??{}).length,0);
 return <section aria-label="Plan personalizado" className="rounded-2xl border border-[#9771D3]/35 bg-[#261F38] p-3.5 sm:p-5">
   <div className="flex min-w-0 items-start gap-3">
    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#9771D3]/20 text-[#CCADFF]"><Brain className="size-5"/></div>
    <div className="min-w-0 flex-1"><h2 className="text-base font-semibold">Tu entrenador personal</h2><p className="mt-1 text-sm text-[#C6B9E4]">{focus.label} · {focus.reason}</p><p className="mt-2 text-xs leading-relaxed text-[#B8ADCA]">{focus.prompt}</p></div>
   </div>
   <div className="mt-3 grid gap-2 sm:grid-cols-2">
    <button onClick={()=>onStart('reviews')} className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#D4B4FF]/30 bg-[#D4B4FF]/10 px-3 text-left text-sm font-medium text-[#D4B4FF]"><span className="flex items-center gap-2"><CalendarClock className="size-4"/>Repasos pendientes · {focus.due}</span><ArrowRight className="size-4"/></button>
    <button onClick={()=>onStart('adaptive')} className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl bg-[#D4B4FF] px-3 text-left text-sm font-semibold text-[#120F1D]"><span className="flex items-center gap-2"><Target className="size-4"/>Practicar 5 posiciones</span><ArrowRight className="size-4"/></button>
   </div>
   <p className="mt-2 text-xs text-[#B8ADCA]">{evidence?evidence+' posiciones únicas registradas.':'Tu dominio se estimará al resolver posiciones sin ayuda.'} Las pistas ayudan a aprender, pero no equivalen a resolver por tu cuenta.</p>
 </section>;
}
