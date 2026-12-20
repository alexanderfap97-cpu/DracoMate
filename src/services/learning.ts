import type {AcademyPuzzle, AnalyzedMove, LessonDefinition, LessonProgressRecord, ReviewItemRecord, SkillKey, SkillProgress} from '../types/index.ts';
import {SKILL_LABELS} from '../types/index.ts';
import {Chess} from 'chess.js';
import {formatSanEs, PIECE_NAMES_ES, PIECE_VALUES, tryPlayMove} from './chessRules.ts';

const DAY = 86400000;
export type EvidenceQuality = 0 | 0.5 | 1;
export interface LearningEvidence { score: number; lastAt: number; sessions: number; }
export interface PracticeEvidence { id: string; quality: EvidenceQuality; now?: number; }

/** Repeating the same answer in one session cannot raise mastery. Delayed
 * retrieval updates evidence for that position, not the number of positions. */
export function recordEvidence(previous: SkillProgress, correct: boolean, evidence?: PracticeEvidence): SkillProgress {
  const now = evidence?.now ?? Date.now();
  const attempts = previous.attempts + 1, successes = previous.correct + Number(correct);
  if (!evidence) {
    return {...previous, attempts, correct: successes, lastPracticedAt: now,
      masteryScore: previous.evidence ? previous.masteryScore : Math.round(successes/attempts*100*(0.4+0.6*Math.min(1,attempts/8)))};
  }
  const items={...previous.evidence};
  const old=items[evidence.id];
  if (!old) items[evidence.id]={score:evidence.quality,lastAt:now,sessions:1};
  else if (now-old.lastAt>=DAY) items[evidence.id]={score:old.score*.35+evidence.quality*.65,lastAt:now,sessions:old.sessions+1};
  else items[evidence.id]={...old,score:Math.min(old.score,evidence.quality)};
  const values=Object.values(items);
  const score=values.reduce((n,v)=>n+v.score,0)/values.length;
  return {...previous,attempts,correct:successes,lastPracticedAt:now,evidence:items,
    masteryScore:Math.round(100*score*(.35+.65*Math.min(1,values.length/8)))};
}
export const SKILL_PROMPTS: Record<SkillKey,string>={
  vision:'Escanea piezas atacadas y defensores antes de mover.',
  safety:'Comprueba si tu jugada permite una captura o un mate rival.',
  threats:'Calcula primero los jaques, capturas y amenazas del adversario.',
  development:'Activa las piezas menores, controla el centro y protege al rey.',
  tactics:'Busca jaques, capturas y amenazas; verifica la respuesta rival.',
  checkmate:'Revisa las casillas de escape del rey antes de dar jaque.',
  endgames:'Activa el rey, calcula tiempos y vigila los peones pasados.',
  strategy:'Encuentra tu pieza menos activa y propón una mejora concreta.',
};
// The diagnostic selects the starting point. Independent board practice takes
// over as soon as it is newer, without granting mastery for repeated exams.
function currentScore(s?:SkillProgress){
  if(!s)return undefined;
  const d=s.diagnostic;
  if(d?.total&&d.at>=(s.lastPracticedAt??0))return 100*d.correct/d.total;
  if(!s.attempts)return undefined;
  if(d?.total&&s.evidence){
    const recent=Object.values(s.evidence).filter(e=>e.lastAt>d.at);
    if(recent.length<8)return 100*(d.correct+recent.reduce((total,e)=>total+e.score,0))/(d.total+recent.length);
  }
  return s.evidence?s.masteryScore:100*s.correct/s.attempts;
}
export function learningFocus(skills:SkillProgress[],queue:ReviewItemRecord[],now=Date.now()){
  const due=queue.filter(q=>q.dueAt<=now).sort((a,b)=>a.dueAt-b.dueAt);
  const score=(key:SkillKey)=>currentScore(skills.find(s=>s.skill===key));
  const development=score('development'),tactics=score('tactics');
  const core:SkillKey=(development??0)<75 && (development??0)<=(tactics??0)?'development':'tactics';
  const weakest=skills.filter(s=>(currentScore(s)??100)<65).sort((a,b)=>currentScore(a)!-currentScore(b)!)[0];
  const skill=due[0]?.skill??((development??0)>=75&&(tactics??0)>=75&&weakest?weakest.skill:core);
  const reason=due.length?'Recupera de memoria las posiciones que te costaron.':
    score(skill)===undefined?(skill==='development'?'Desarrolla una pieza con una amenaza concreta.':'Comprueba si puedes aprovechar una pieza mal defendida.'):
    score(skill)!>=75?'Prueba el patrón en una posición nueva y calcula la respuesta rival.':'Practica este objetivo sin pistas antes de subir la dificultad.';
  return {skill,due:due.length,reason,prompt:SKILL_PROMPTS[skill],label:SKILL_LABELS[skill]};
}
export function recommendLesson(lessons:LessonDefinition[], progress:Map<string,LessonProgressRecord>,skill:SkillKey,stats:SkillProgress[]){
  const pending=lessons.filter(l=>progress.get(l.id)?.status!=='completed');
  const available=pending.filter(l=>l.prerequisites.every(id=>progress.get(id)?.status==='completed'||!lessons.some(x=>x.id===id)));
  const strength=currentScore(stats.find(s=>s.skill===skill))??0;
  const route=skill==='development'?(strength<50?['workshop-development','workshop-initiative']:['workshop-initiative','workshop-development']):
    skill==='tactics'?(strength>=75?['real-discovered','real-deflect','real-pin','real-fork']:['real-fork','real-pin','real-skewer']):[];
  const target=route.map(id=>available.find(l=>l.id===id)).find(Boolean);
  return target??available.find(l=>l.skill===skill)??available.find(l=>l.skill==='development'||l.skill==='tactics')??available[0]??pending[0]??lessons.find(l=>l.skill===skill)??lessons[0];
}
export function choosePracticePuzzles(puzzles:AcademyPuzzle[],skill:SkillKey,stats:SkillProgress[], solved:string[],limit=5){
  const target=stats.find(s=>s.skill===skill);
  const rating=Math.round(550+(currentScore(target)??0)*9);
  const seen=new Set(solved);
  const match=(p:AcademyPuzzle)=>p.skill===skill||(skill==='threats'&&p.skill==='safety')||(skill==='vision'&&p.skill==='tactics')||(skill==='strategy'&&p.skill==='development');
  const normalized=(p:AcademyPuzzle)=>Math.abs(p.rating-rating)+(match(p)?0:1200)+(seen.has(p.id)?1600:0);
  return [...puzzles].sort((a,b)=>Math.floor(normalized(a)/100)-Math.floor(normalized(b)/100)).slice(0,limit);
}
export function criticalSkill(move: Pick<AnalyzedMove,'fenBefore'|'fenAfter'|'uci'|'bestMoveUci'|'replyLine'|'mateAfter'|'mateBefore'|'color'>):SkillKey {
  if(move.mateAfter!==null&&move.mateAfter!==0&&Math.sign(move.mateAfter)!==(move.color==='w'?1:-1))return 'checkmate';
  const best=move.bestMoveUci?tryPlayMove(move.fenBefore,move.bestMoveUci):null;
  if(best&&new Chess(best.nextFen).isCheckmate())return 'checkmate';
  const reply=move.replyLine?.[0]?tryPlayMove(move.fenAfter,move.replyLine[0]):null;
  if(reply?.move.captured&&PIECE_VALUES[reply.move.captured]>=3)return 'safety';
  if(reply?.move.san.endsWith('+')||reply?.move.san.endsWith('#'))return 'threats';
  const c=new Chess(move.fenBefore);
  const material=c.board().flat().filter(p=>p&&p.type!=='k'&&p.type!=='p').length;
  if(material<=4)return 'endgames';
  if(best?.move.captured||best?.move.san.includes('+'))return 'tactics';
  if(Number(move.fenBefore.split(' ')[5])<=12)return 'development';
  return 'strategy';
}
/** Only report concrete, legal opponent replies, not invented causal stories. */
export function explainReply(fenAfter:string, replyLine:string[]|undefined):string|null{
  const reply=replyLine?.[0]?tryPlayMove(fenAfter,replyLine[0]):null;
  if(!reply)return null;
  const san=formatSanEs(reply.move.san);
  if(new Chess(reply.nextFen).isCheckmate())return `El rival puede dar mate con ${san}.`;
  if(reply.move.captured)return `La respuesta del motor es ${san}: captura ${PIECE_NAMES_ES[reply.move.captured]} en ${reply.move.to}.`;
  if(reply.move.san.includes('+'))return `La respuesta del motor es ${san}, dando jaque. Comprueba cómo responderías.`;
  return `La respuesta principal del motor es ${san}. Compara la posición después de esta jugada con la alternativa.`;
}
export const isCritical=(m:AnalyzedMove)=>['blunder','mistake','miss','inaccuracy'].includes(m.classification??'')&&Boolean(m.bestMoveUci&&m.bestMoveUci!==m.uci);
export function keyMistakes(moves:AnalyzedMove[],color:'w'|'b',max=5){
  return moves.filter(m=>m.color===color&&isCritical(m)).sort((a,b)=>(b.cpLoss??0)-(a.cpLoss??0)).slice(0,max);
}
export function legalLine(fen:string,moves:string[],limit=6){
  const line:{fen:string;san:string;uci:string;from:string;to:string}[]=[];
  for(const uci of moves.slice(0,limit)){
    const p=tryPlayMove(fen,uci);if(!p)break;
    line.push({fen:p.nextFen,san:p.move.san,uci:p.uci,from:p.move.from,to:p.move.to});fen=p.nextFen;
  }
  return line;
}
