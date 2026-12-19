import {Award,CheckCircle2,Flame,Target} from 'lucide-react';
import type {SkillProgress,UserProfileRecord} from '../../types/index.ts';
import {SKILL_LABELS} from '../../types/index.ts';
export function learningMilestones(skills:SkillProgress[],profile:UserProfileRecord){
 const evidence=skills.flatMap(s=>Object.values(s.evidence??{}));
 const independent=evidence.filter(e=>e.score>=.99).length;
 const recovered=evidence.filter(e=>e.sessions>=2&&e.score>=.70).length;
 const proven=skills.filter(s=>Object.keys(s.evidence??{}).length>=8&&s.masteryScore>=70&&Object.values(s.evidence??{}).some(e=>e.sessions>=2&&e.score>=.70));
 return [
 {id:'independent',title:'Decisiones propias',description:'Resuelve 20 posiciones distintas con evidencia de acierto independiente.',progress:Math.min(20,independent),target:20},
 {id:'retrieval',title:'Memoria duradera',description:'Recupera 8 posiciones después de al menos un día, con evidencia consistente.',progress:Math.min(8,recovered),target:8},
 {id:'skills',title:'Dominio equilibrado',description:'Demuestra dominio en 4 habilidades (8 posiciones, ≥70% y repaso diferido).',progress:Math.min(4,proven.length),target:4},
 {id:'assessment',title:'Tu propia evolución',description:'Completa las dos mediciones independientes, separadas por al menos 7 días.',progress:Math.min(2,profile.progressAssessments?.length??0),target:2}
 ];
}
export function LearningMilestones({skills,profile}:{skills:SkillProgress[];profile:UserProfileRecord}){
 const milestones=learningMilestones(skills,profile);
 return <section className="rounded-2xl border border-[#7853BA]/35 bg-[#1B2332] p-4 sm:p-5" aria-label="Logros de aprendizaje">
  <h3 className="flex items-center gap-2 text-base font-semibold text-[#E6EBF5]"><Award className="size-5 text-[#D4AF37]"/>Conquistas de aprendizaje</h3>
  <p className="mt-1 text-xs text-[#98A4BA]">Distinciones por comprensión, no por repetir XP.</p>
  <div className="mt-3 grid gap-2 sm:grid-cols-2">
   {milestones.map((m,i)=>{const done=m.progress>=m.target,Icon=done?CheckCircle2:i===1?Flame:Target;return <div key={m.id} className={`rounded-xl border p-3 ${done?'border-[#35C98A]/40 bg-[#35C98A]/8':'border-white/10 bg-[#151B27]'}`}><div className="flex items-center gap-2"><Icon className={`size-4 ${done?'text-[#35C98A]':'text-[#D4AF37]'}`}/><span className="flex-1 text-sm font-semibold text-[#E6EBF5]">{m.title}</span><span className="text-xs font-mono text-[#D4AF37]">{m.progress}/{m.target}</span></div><p className="mt-1 text-xs text-[#98A4BA]">{m.description}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className={`h-full rounded-full ${done?'bg-[#35C98A]':'bg-[#D4AF37]'}`} style={{width:`${m.progress/m.target*100}%`}}/></div></div>})}
  </div>
 </section>;
}
