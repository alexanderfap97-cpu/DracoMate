import {Chess,type Move,type Square} from 'chess.js';
import {tryPlayMove} from './chessRules.ts';
import type {SkillKey,UserProfileRecord} from '../types/index.ts';

export type AssessmentForm='A'|'B';
export type AssessmentAnswer={questionId:string;skill:SkillKey;correct:boolean};
export type ProgressAssessmentRecord={form:AssessmentForm;startedAt:number;completedAt:number;answers:AssessmentAnswer[]};
export type ProgressAssessmentDraft={form:AssessmentForm;startedAt:number;answers:AssessmentAnswer[]};
export interface AssessmentQuestion {id:string;skill:SkillKey;fen:string;prompt:string;solutions:string[];}
const DAY=86400000;
export const FOLLOW_UP_INTERVAL=7*DAY;
const uci=(m:Move)=>m.from+m.to+(m.promotion??'');
const opening=(san:string)=>{const b=new Chess();san.split(' ').forEach(m=>b.move(m));return b.fen();};
const build=(form:AssessmentForm,n:number,skill:SkillKey,fen:string,prompt:string,criterion:(m:Move)=>boolean):AssessmentQuestion=>{
 const b=new Chess(fen),solutions=b.moves({verbose:true}).filter(criterion).map(uci);
 if(!solutions.length)throw Error('Evaluación sin respuesta: '+form+n);
 return {id:form+'-'+n,skill,fen,prompt,solutions};
};
const capture=(square:Square)=>(m:Move)=>m.to===square&&Boolean(m.captured);
const save=(square:Square)=>(m:Move)=>m.from===square&&!m.captured&&!new Chess(m.after).isAttacked(m.to,m.color==='w'?'b':'w');
const knightFork=(m:Move)=>m.piece==='n'&&m.san.endsWith('+')&&new Chess(m.after).board().flat().some(p=>p&&p.color!==m.color&&['q','r','b','n'].includes(p.type)&&new Chess(m.after).attackers(p.square,m.color).includes(m.to));
const dev=(square:Square,target:Square)=>(m:Move)=>m.from===square&&!m.captured&&new Chess(m.after).attackers(target,m.color).includes(m.to);
const mate=(m:Move)=>m.san.endsWith('#');
const promotion=(m:Move)=>m.promotion==='q';
const openRook=(m:Move)=>m.piece==='r'&&m.from[0]!==m.to[0]&&!new Chess(m.after).board().flat().some(p=>p?.type==='p'&&p.square[0]===m.to[0])&&!new Chess(m.after).isAttacked(m.to,m.color==='w'?'b':'w');
const escape=(m:Move)=>m.piece==='k'&&!m.captured;
const stopPawn=(from:Square,to:Square)=>(m:Move)=>{
 const board=new Chess(m.after);if(m.piece!=='k')return false;
 try{board.move({from,to});return board.moves({verbose:true}).some(next=>next.piece==='k'&&next.to===to&&next.captured==='p');}catch{return false;}
};
const activeKnight=(m:Move)=>{
 const board=new Chess(m.after);return m.piece==='n'&&!board.isAttacked(m.to,m.color==='w'?'b':'w')&&(['d4','e4','d5','e5'] as Square[]).filter(s=>board.attackers(s,m.color).includes(m.to)).length>=2;
};
const a=(n:number,s:SkillKey,f:string,p:string,c:(m:Move)=>boolean)=>build('A',n,s,f,p,c);
const b=(n:number,s:SkillKey,f:string,p:string,c:(m:Move)=>boolean)=>build('B',n,s,f,p,c);
/** Parallel task objectives, distinct original positions. Not normative or Elo validated.
 * No answers shown during assessment; these items are excluded from lesson/puzzle banks. */
export const ASSESSMENT_FORMS:Record<AssessmentForm,AssessmentQuestion[]>={
 A:[
 a(1,'vision','6k1/8/8/2b5/8/2R5/8/7K w - - 0 24','Captura la pieza rival indefensa.',capture('c5')),
 a(2,'safety','6k1/8/8/8/3q4/8/3R4/7K w - - 0 24','Retira la torre atacada sin capturar a una casilla que no ataque ninguna pieza negra.',save('d2')),
 a(3,'threats','5k2/8/8/8/8/8/6P1/r4K2 w - - 0 24','Responde al jaque moviendo el rey sin capturar.',escape),
 a(4,'development',opening('d4 d5 Nf3 Nf6 c4 e6'),'Desarrolla el caballo de b1 sin capturar para controlar d5.',dev('b1','d5')),
 a(5,'tactics','8/2q3k1/8/8/5N2/8/8/6K1 w - - 0 30','Encuentra un jaque de caballo que ataque también una pieza valiosa.',knightFork),
 a(6,'tactics','8/8/8/4k3/7r/8/3N4/1K6 w - - 0 30','Da jaque con el caballo y ataca simultáneamente la torre.',knightFork),
 a(7,'checkmate','6k1/5ppp/8/8/8/8/1PP2PPP/R5K1 w - - 0 30','Da jaque mate en una jugada.',mate),
 a(8,'checkmate','7k/6pp/8/5K2/8/8/8/4R3 w - - 0 30','Da jaque mate en una jugada.',mate),
 a(9,'endgames','4k3/1P6/8/8/8/8/8/4K3 w - - 0 30','Corona el peón en dama.',promotion),
 a(10,'endgames','k7/8/8/8/8/5K1p/8/8 w - - 0 30','El peón negro amenaza h2. Mueve tu rey para poder capturarlo después de ...h2.',stopPawn('h3','h2')),
 a(11,'strategy','4k3/pp1p1ppp/8/8/8/8/PP1P1PPP/R5K1 w - - 0 30','Coloca la torre en otra columna abierta y no atacada.',openRook),
 a(12,'strategy','4k3/6p1/8/8/N7/8/6P1/6K1 w - - 0 30','Mejora el caballo: llévalo a una casilla segura que controle al menos dos de d4, e4, d5 y e5.',activeKnight),
 ],
 B:[
 b(1,'vision','5k2/8/4n3/8/8/4R3/8/5K2 w - - 0 25','Captura la pieza rival indefensa.',capture('e6')),
 b(2,'safety','5k2/8/8/4q3/8/4R3/8/5K2 w - - 0 25','Retira la torre atacada sin capturar a una casilla que no ataque ninguna pieza negra.',save('e3')),
 b(3,'threats','7k/8/8/8/8/8/1P6/2K4r w - - 0 25','Responde al jaque moviendo el rey sin capturar.',escape),
 b(4,'development',opening('e4 e5 Bc4 Nf6 d3 Nc6'),'Desarrolla el caballo de g1 sin capturar para controlar e5.',dev('g1','e5')),
 b(5,'tactics','8/8/2k5/8/6q1/5N2/8/K7 w - - 0 31','Encuentra un jaque de caballo que ataque también una pieza valiosa.',knightFork),
 b(6,'tactics','8/8/3k4/6r1/8/2N5/8/K7 w - - 0 31','Da jaque con el caballo y ataca simultáneamente la torre.',knightFork),
 b(7,'checkmate','k7/ppp5/8/8/8/8/PPP3PP/5RK1 w - - 0 31','Da jaque mate en una jugada.',mate),
 b(8,'checkmate','k7/pp6/8/2K5/8/8/8/3R4 w - - 0 31','Da jaque mate en una jugada.',mate),
 b(9,'endgames','3k4/6P1/8/8/8/8/8/3K4 w - - 0 31','Corona el peón en dama.',promotion),
 b(10,'endgames','7k/8/8/8/8/p1K5/8/8 w - - 0 31','El peón negro amenaza a2. Mueve tu rey para poder capturarlo después de ...a2.',stopPawn('a3','a2')),
 b(11,'strategy','3k4/p1p1pppp/8/8/8/8/P1P1PPPP/5R1K w - - 0 31','Coloca la torre en otra columna abierta y no atacada.',openRook),
 b(12,'strategy','4k3/1p6/8/8/7N/8/1P6/1K6 w - - 0 31','Mejora el caballo: llévalo a una casilla segura que controle al menos dos de d4, e4, d5 y e5.',activeKnight),
 ]
};
export function assessmentAvailability(profile:Pick<UserProfileRecord,'progressAssessments'|'progressAssessmentDraft'>,now=Date.now()){
 const history=profile.progressAssessments??[];
 if(profile.progressAssessmentDraft)return {form:profile.progressAssessmentDraft.form,available:true,reason:'Continúa tu evaluación empezada.'};
 const baseline=history.find(h=>h.form==='A');
 if(!baseline)return {form:'A' as const,available:true,reason:'Realiza la medición inicial'};
 if(history.some(h=>h.form==='B'))return {form:'B' as const,available:false,reason:'Completaste las dos formas. Repetirlas ya no mediría transferencia independiente.'};
 const due=baseline.completedAt+FOLLOW_UP_INTERVAL;
 return {form:'B' as const,available:now>=due,reason:now>=due?'Realiza la medición de seguimiento':`Disponible en ${Math.ceil((due-now)/DAY)} día(s). Practica antes de medir de nuevo.`};
}
export function startAssessment(profile:UserProfileRecord,now=Date.now()){
 const available=assessmentAvailability(profile,now);
 if(!available.available||profile.progressAssessmentDraft)return profile;
 return {...profile,progressAssessmentDraft:{form:available.form,startedAt:now,answers:[]}};
}
export function recordAssessment(profile:UserProfileRecord,questionId:string,move:string|null,now=Date.now()):UserProfileRecord{
 const draft=profile.progressAssessmentDraft;if(!draft)return profile;
 const questions=ASSESSMENT_FORMS[draft.form],q=questions[draft.answers.length];
 if(!q||q.id!==questionId)return profile;
 const played=move?tryPlayMove(q.fen,move):null;if(move&&!played)return profile;
 const answers=[...draft.answers,{questionId:q.id,skill:q.skill,correct:played!==null&&q.solutions.includes(played.uci)}];
 if(answers.length<questions.length)return {...profile,progressAssessmentDraft:{...draft,answers}};
 return {...profile,progressAssessmentDraft:undefined,progressAssessments:[...(profile.progressAssessments??[]),{...draft,answers,completedAt:now}]};
}
export const resultScore=(record:ProgressAssessmentRecord)=>record.answers.filter(a=>a.correct).length;
/** Reject malformed assessment data on backup import; never inflate progress. */
export function validAssessmentData(profile:Pick<UserProfileRecord,'progressAssessments'|'progressAssessmentDraft'>){
 const history=profile.progressAssessments;
 const draft=profile.progressAssessmentDraft;
 const valid=(record:ProgressAssessmentDraft,complete:boolean)=>{
  if(!record||!['A','B'].includes(record.form)||!Number.isFinite(record.startedAt)||!Array.isArray(record.answers))return false;
  const questions=ASSESSMENT_FORMS[record.form];
  if(complete?record.answers.length!==questions.length:record.answers.length>=questions.length)return false;
  return record.answers.every((a,i)=>a&&a.questionId===questions[i].id&&a.skill===questions[i].skill&&typeof a.correct==='boolean');
 };
 if(history!==undefined&&(!Array.isArray(history)||history.length>2||history.some((r,i)=>r?.form!==(i===0?'A':'B')||!valid(r,true)||!Number.isFinite(r.completedAt)||r.completedAt<r.startedAt)))return false;
 if(draft!==undefined&&(!valid(draft,false)||draft.form!==((history?.length??0)===0?'A':'B')||(history?.length??0)>=2))return false;
 return true;
}
