import {describe,it,expect} from 'vitest';
import {Chess} from 'chess.js';
import {recordEvidence,learningFocus,choosePracticePuzzles,criticalSkill,explainReply,keyMistakes,legalLine} from '../services/learning.ts';
import {createReviewItem,scheduleNextReview,getDueReviews} from '../services/spacedRepetition.ts';
import {CALCULATION_LESSON} from '../curriculum/calculation.ts';
import {createDefaultProfile} from '../storage/db.ts';
import {getDailyAndWeeklyMissions,getTodayKey,getWeekKey} from '../services/gamification.ts';
import {ACADEMY_PUZZLES} from '../data/puzzles.ts';
import {tryPlayMove} from '../services/chessRules.ts';
import type {SkillProgress,AnalyzedMove} from '../types/index.ts';

const fresh:SkillProgress={skill:'vision',attempts:0,correct:0,lastPracticedAt:null,masteryScore:0};
describe('learners, not XP meters',()=>{
 it('does not turn repetitions or hinted solutions into mastery',()=>{
  const a=recordEvidence(fresh,false,{id:'position',quality:0,now:1000});
  const b=recordEvidence(a,true,{id:'position',quality:0.5,now:2000});
  const c=recordEvidence(b,true,{id:'position',quality:1,now:3000});
  expect(c.masteryScore).toBe(0);expect(Object.keys(c.evidence!)).toHaveLength(1);
  const d=recordEvidence(c,true,{id:'position',quality:1,now:86402000});
  expect(d.masteryScore).toBeGreaterThan(0);expect(d.masteryScore).toBeLessThan(50);
 });
 it('selects five unique positions from appropriate skill and prioritizes pending review',()=>{
  const ids=choosePracticePuzzles(ACADEMY_PUZZLES,'checkmate',[],[],5);
  expect(ids).toHaveLength(5);expect(new Set(ids.map(p=>p.id)).size).toBe(5);expect(ids.every(p=>p.skill==='checkmate')).toBe(true);
  const p=ids[0];const item=createReviewItem({id:'x',itemType:'puzzle',refId:p.id,skill:p.skill,fen:p.fen,solutionUci:p.solutionMovesUci[0],prompt:'Practica',explanation:'Mate'},100);
  expect(getDueReviews([item],100)).toHaveLength(1);expect(learningFocus([fresh],[item],100).skill).toBe('checkmate');
  expect(scheduleNextReview(item,true,true,100).repetitions).toBe(0);
 });
 it('uses real dates for missions rather than lifetime totals',()=>{
  const profile={...createDefaultProfile(),totalPuzzlesSolved:100,totalGamesPlayed:10,dailyPuzzles:3,dailyPuzzlesDate:'1900-01-01',weeklyGames:2,weeklyGamesKey:'1900-W01'};
  expect(getDailyAndWeeklyMissions(profile).daily.find(m=>m.id==='daily-puzzles')?.progress).toBe(0);
  expect(getDailyAndWeeklyMissions(profile).weekly.find(m=>m.id==='weekly-games')?.progress).toBe(0);
  expect(getDailyAndWeeklyMissions({...profile,dailyPuzzlesDate:getTodayKey(),weeklyGamesKey:getWeekKey()}).weekly.find(m=>m.id==='weekly-games')?.completed).toBe(true);
 });
 it('all five calculation positions force one reply then mate',()=>{
  for(const e of CALCULATION_LESSON.exercises){const c=new Chess(e.fen);const [a,b]=e.sequence!.playerMoves;const r=e.sequence!.opponentReplies[0];
   const play=(u:string)=>c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});play(a);expect(c.moves()).toHaveLength(1);play(r);play(b);expect(c.isCheckmate(),e.id).toBe(true);}
 });
 it('explains only legal replies and selects mistakes of the chosen side',()=>{
  const c=new Chess();c.move('f3');c.move('e5');const before=c.fen();const played=tryPlayMove(before,'g2g4')!;
  const m={fenBefore:before,fenAfter:played.nextFen,uci:'g2g4',bestMoveUci:'e2e4',replyLine:['d8h4'],mateAfter:-1,mateBefore:null,color:'w',classification:'blunder',cpLoss:10000} as AnalyzedMove;
  expect(criticalSkill(m)).toBe('checkmate');expect(explainReply(m.fenAfter,m.replyLine)).toContain('mate');expect(explainReply(m.fenAfter,['a1a8'])).toBeNull();
  expect(keyMistakes([m],'w')).toHaveLength(1);expect(keyMistakes([m],'b')).toHaveLength(0);expect(legalLine(m.fenAfter,['d8h4','a1a8'])).toHaveLength(1);
 });
});
