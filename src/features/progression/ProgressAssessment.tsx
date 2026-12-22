import {useRef,useState} from 'react';
import {ClipboardCheck,Target} from 'lucide-react';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {BOARD_THEMES} from '../../services/gamification.ts';
import {ASSESSMENT_FORMS,assessmentAvailability,resultScore} from '../../services/progressAssessment.ts';
import {SKILL_LABELS,type UserProfileRecord} from '../../types/index.ts';

export function ProgressAssessment({profile,onStart,onAnswer}:{profile:UserProfileRecord;onStart:()=>Promise<void>;onAnswer:(id:string,uci:string|null)=>Promise<void>}){
 const [busy,setBusy]=useState(false);
 const busyRef=useRef(false);
 const [error,setError]=useState<string|null>(null);
 const draft=profile.progressAssessmentDraft;
 const history=profile.progressAssessments??[];
 const availability=assessmentAvailability(profile);
 const question=draft?ASSESSMENT_FORMS[draft.form][draft.answers.length]:undefined;
 const begin=async()=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);setError(null);try{await onStart();}catch{setError('No se pudo guardar la prueba. Inténtalo de nuevo.');}finally{busyRef.current=false;setBusy(false);}};
 const answer=async(uci:string|null)=>{if(!question||busyRef.current)return;busyRef.current=true;setBusy(true);setError(null);try{await onAnswer(question.id,uci);}catch{setError('No se pudo registrar la respuesta. Inténtalo de nuevo.');}finally{busyRef.current=false;setBusy(false);}};
 const baseline=history.find(h=>h.form==='A'),followup=history.find(h=>h.form==='B');
 const delta=baseline&&followup?resultScore(followup)-resultScore(baseline):null;
 const theme=BOARD_THEMES.find(t=>t.id===profile.settings.boardThemeId)??BOARD_THEMES[0];
 return <section className="rounded-2xl border border-[#D4B4FF]/30 bg-[#261F38] p-4 sm:p-5" aria-label="Medición de aprendizaje">
  <div className="flex items-start gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#D4B4FF]/15 text-[#D4B4FF]"><ClipboardCheck className="size-5"/></div><div><h3 className="text-base font-semibold text-[#F6F1FF]">Prueba de progreso independiente</h3><p className="mt-1 text-sm text-[#B8ADCA]">12 posiciones por prueba, sin pistas ni corrección inmediata. Mide tu comprensión, no tus XP.</p></div></div>
  {question&&draft?<div className="mt-4 grid items-start gap-3 md:grid-cols-2">
   <div className="mx-auto w-full max-w-[420px]"><ChessBoard key={question.id} fen={question.fen} orientation={question.fen.split(' ')[1] as 'w'|'b'} allowedColor={question.fen.split(' ')[1] as 'w'|'b'} interactive={!busy} onMove={m=>void answer(m.from+m.to+(m.promotion??''))} theme={theme} showCoordinates={profile.settings.showCoordinates} showLegalMoves={false} animationsEnabled={false}/></div>
   <div><div className="text-xs font-semibold text-[#D4B4FF]" role="status">Prueba {draft.form} · {draft.answers.length+1}/{ASSESSMENT_FORMS[draft.form].length}</div><h4 className="mt-2 text-lg font-semibold text-[#F6F1FF]">{question.prompt}</h4><p className="mt-2 text-sm text-[#B8ADCA]">Juega una sola respuesta. Se registra sin revelar si fue correcta; puedes salir y continuar más tarde.</p><button type="button" onClick={()=>void answer(null)} disabled={busy} className="mt-4 min-h-[44px] rounded-xl border border-white/15 px-4 text-sm text-[#F6F1FF] disabled:opacity-50">No lo sé · pasar</button></div>
  </div>:<div className="mt-4 space-y-3">
   <div className="grid grid-cols-2 gap-2">
    {(['A','B'] as const).map(f=>{const record=history.find(h=>h.form===f);return <div key={f} className="rounded-xl border border-white/10 bg-[#1C172C] p-3"><p className="text-xs text-[#B8ADCA]">{f==='A'?'Medición inicial':'Seguimiento (≥ 7 días)'}</p><p className="mt-1 text-xl font-bold text-[#F6F1FF]">{record?`${resultScore(record)}/${record.answers.length}`:'Pendiente'}</p>{record&&<p className="mt-1 text-xs text-[#B8ADCA]">{new Date(record.completedAt).toLocaleDateString('es-DO')}</p>}</div>})}
   </div>
   {availability.available&&<button type="button" disabled={busy} onClick={()=>void begin()} className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4B4FF] px-3 font-semibold text-[#120F1D] disabled:opacity-50"><Target className="size-4"/>{availability.reason}</button>}
   {!availability.available&&<p className="rounded-lg bg-[#1C172C] p-3 text-sm text-[#F6F1FF]">{availability.reason}</p>}
   {delta!==null&&baseline&&followup&&<div className="rounded-xl border border-white/10 bg-[#1C172C] p-3"><p className="font-semibold text-[#F6F1FF]">Cambio observado: {delta>0?'+':''}{delta} respuesta(s) de 12</p><div className="mt-2 space-y-2">{Object.entries(SKILL_LABELS).map(([skill,label])=>{const a=baseline.answers.filter(x=>x.skill===skill),b=followup.answers.filter(x=>x.skill===skill);return <div key={skill} className="flex justify-between gap-2 text-xs text-[#C8D1E0]"><span>{label}</span><span className="font-mono">{a.filter(x=>x.correct).length}/{a.length} → {b.filter(x=>x.correct).length}/{b.length}</span></div>})}</div></div>}
  </div>}
  {error&&<p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
  <p className="mt-3 text-xs leading-relaxed text-[#B8ADCA]">Dos formas con objetivos similares y posiciones diferentes. Es una medida local orientativa, no una prueba psicométrica, un Elo ni una demostración causal de mejora. No se envían tus resultados a un servidor.</p>
 </section>;
}
