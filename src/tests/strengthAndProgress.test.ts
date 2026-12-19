import {afterEach,describe,expect,it,vi} from 'vitest';
import {Chess} from 'chess.js';
import {StockfishClient} from '../engine/stockfishClient.ts';
import {stockfishMode,stockfishPracticeProfile,thinkTimeMs,waitForThinkTime} from '../engine/opponentDifficulty.ts';
import {attentionRate} from '../engine/humanAttention.ts';
import {selectBotMoveFromCandidates} from '../engine/botSelector.ts';
import {ACADEMY_BOTS} from '../data/bots.ts';
import {ASSESSMENT_FORMS,assessmentAvailability,FOLLOW_UP_INTERVAL,startAssessment,recordAssessment,resultScore,validAssessmentData} from '../services/progressAssessment.ts';
import {createDefaultProfile} from '../storage/db.ts';
import {strategicFacts,pawnStructure,strategicComparison} from '../services/strategy.ts';
import {PUBLISHED_LESSONS} from '../curriculum/lessons.ts';
import {tryPlayMove} from '../services/chessRules.ts';

const START=new Chess().fen();
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
class FakeWorker {
 static commands:string[]=[];
 private limited=false;
 onmessage:(event:{data:string})=>void=()=>{};
 onerror:()=>void=()=>{};
 postMessage(c:string){
  FakeWorker.commands.push(c);
  const emit=(data:string)=>queueMicrotask(()=>this.onmessage({data}));
  if(c==='uci'){emit('id name Stockfish 19 Lite WASM');emit('option name UCI_LimitStrength type check default false');emit('option name UCI_Elo type spin default 1320 min 1320 max 3190');emit('uciok');}
  if(c==='isready')emit('readyok');
  if(c.includes('UCI_LimitStrength value'))this.limited=c.endsWith('true');
  if(c.startsWith('go ')){emit('info depth 8 multipv 1 score cp 30 pv e2e4 e7e5');emit('bestmove '+(this.limited?'d2d4':'e2e4'));}
 }
 terminate(){}
}
describe('Dificultad y ritmo real del rival',()=>{
 it('aplica límite UCI nativo, conserva bestmove y restaura fuerza completa para análisis',async()=>{
  FakeWorker.commands=[];vi.stubGlobal('Worker',FakeWorker);
  const engine=new StockfishClient();
  const result=await engine.analyze({fen:START,eloLimit:1500});
  expect(result[0].bestMoveUci).toBe('d2d4');
  expect(result[0].scoreCp).toBeNull();
  expect(FakeWorker.commands).toContain('setoption name UCI_Elo value 1500');
  expect(FakeWorker.commands).toContain('setoption name UCI_LimitStrength value true');
  const full=await engine.analyze({fen:START});
  expect(full[0].bestMoveUci).toBe('e2e4');expect(full[0].scoreCp).toBe(30);
  expect(FakeWorker.commands.lastIndexOf('setoption name UCI_LimitStrength value false')).toBeGreaterThan(FakeWorker.commands.lastIndexOf('setoption name UCI_LimitStrength value true'));
  await expect(engine.analyze({fen:START,eloLimit:250})).rejects.toThrow(/no es compatible/);
  engine.dispose();
 });
 it('separa práctica principiante de la escala nativa y mantiene orden de atención',()=>{
  expect(stockfishMode(250)).toBe('practice');expect(stockfishMode(1320)).toBe('limited');expect(stockfishMode(0)).toBe('full');
  expect(stockfishPracticeProfile(400).estimatedRating).toBe(400);
  expect(ACADEMY_BOTS.every((b,i)=>i===0||attentionRate(b.estimatedRating)<attentionRate(ACADEMY_BOTS[i-1].estimatedRating))).toBe(true);
 });
 it('usa opciones humanas legales distintas de la primera línea del motor',()=>{
  let seed=81;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const moves=new Set<string>();
  for(let i=0;i<60;i++){const p=selectBotMoveFromCandidates(START,ACADEMY_BOTS[0],[{depth:4,scoreCp:30,mateIn:null,bestMoveUci:'e2e4',pv:['e2e4']}],rng)!;expect(tryPlayMove(START,p.uci)).not.toBeNull();moves.add(p.uci);}
  expect(moves.size).toBeGreaterThan(5);
 });
 it('respeta una pausa mínima y permite cancelar el turno sin jugadas tardías',async()=>{
  vi.useFakeTimers();vi.setSystemTime(0);
  const target=thinkTimeMs(START,250,()=>0);expect(target).toBeGreaterThanOrEqual(2000);expect(thinkTimeMs(START,1600,()=>.99)).toBeLessThan(5200);
  let done=false;const promise=waitForThinkTime(0,target).then(()=>{done=true;});
  await vi.advanceTimersByTimeAsync(target-1);expect(done).toBe(false);await vi.advanceTimersByTimeAsync(1);await promise;expect(done).toBe(true);
  const controller=new AbortController();const canceled=waitForThinkTime(Date.now(),3000,controller.signal);
  const rejection=expect(canceled).rejects.toThrow('Turno cancelado');controller.abort();await rejection;
 });
});
describe('Prueba de transferencia sin XP',()=>{
 it('tiene dos formas de doce con objetivos equivalentes, legales y distintas del currículo',()=>{
  const key=(fen:string)=>fen.split(' ').slice(0,4).join(' ');
  const taught=new Set(PUBLISHED_LESSONS.flatMap(l=>l.exercises.map(e=>key(e.fen))));
  const all=[...ASSESSMENT_FORMS.A,...ASSESSMENT_FORMS.B];
  expect(new Set(all.map(q=>key(q.fen))).size).toBe(24);
  expect(ASSESSMENT_FORMS.A.map(q=>q.skill)).toEqual(ASSESSMENT_FORMS.B.map(q=>q.skill));
  for(const q of all){expect(q.solutions.length).toBeGreaterThan(0);expect(taught.has(key(q.fen)),q.id).toBe(false);for(const move of q.solutions)expect(tryPlayMove(q.fen,move)).not.toBeNull();}
 });
 it('registra un solo intento, persiste el borrador y bloquea la segunda forma hasta 7 días',()=>{
  let p=startAssessment(createDefaultProfile(),1000);
  const q=ASSESSMENT_FORMS.A[0];
  p=recordAssessment(p,q.id,q.solutions[0],2000);
  expect(p.progressAssessmentDraft?.answers.length).toBe(1);
  expect(recordAssessment(p,q.id,q.solutions[0],2000)).toBe(p);
  for(const q of ASSESSMENT_FORMS.A.slice(1))p=recordAssessment(p,q.id,null,2000);
  expect(p.progressAssessmentDraft).toBeUndefined();
  expect(resultScore(p.progressAssessments![0])).toBe(1);expect(p.xp).toBe(0);
  expect(assessmentAvailability(p,2000+FOLLOW_UP_INTERVAL-1).available).toBe(false);
  p=startAssessment(p,2000+FOLLOW_UP_INTERVAL);expect(p.progressAssessmentDraft?.form).toBe('B');
  for(const q of ASSESSMENT_FORMS.B)p=recordAssessment(p,q.id,q.solutions[0],2000+FOLLOW_UP_INTERVAL+1);
  expect(resultScore(p.progressAssessments![1])).toBe(12);expect(assessmentAvailability(p).available).toBe(false);expect(validAssessmentData(p)).toBe(true);
  expect(validAssessmentData({...p,progressAssessmentDraft:{form:'A',startedAt:0,answers:[]}})).toBe(false);
 });
});
describe('Explicación estratégica basada en el tablero',()=>{
 it('identifica actividad, centro, enroque y estructuras sin fingir una evaluación',()=>{
  expect(strategicFacts(START,'g1f3').some(s=>s.includes('Desarrollo'))).toBe(true);
  const comparison=strategicComparison(START,'a2a3','e2e4');expect(comparison.alternative?.san).toBe('e4');
  expect(strategicFacts('4k3/ppp2ppp/8/8/8/8/PPP2PPP/R5K1 w - - 0 1','a1d1').some(s=>s.includes('Columna abierta'))).toBe(true);
  expect(pawnStructure('4k3/8/8/8/4P3/8/8/4K3 w - - 0 1','w').passed).toEqual(['e4']);
  expect(strategicFacts(START,'a1a8')).toEqual([]);
 });
});
