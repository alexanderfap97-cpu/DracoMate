import {describe,it,expect} from 'vitest';
import {Chess} from 'chess.js';
import {assessMove,engineValue,terminalEvaluation,knownBookPrefix,moveAccuracy,summarizeReview} from '../services/gameReview.ts';
import {tryPlayMove} from '../services/chessRules.ts';
import {puzzleStart,puzzleStep} from '../services/puzzleFlow.ts';
import {selectBotMoveFromCandidates} from '../engine/botSelector.ts';
import {ACADEMY_BOTS} from '../data/bots.ts';
import type {AcademyPuzzle,EngineEvaluation} from '../types/index.ts';
import fs from 'node:fs';
const evalOf=(cp:number,uci:string):EngineEvaluation=>({scoreCp:cp,mateIn:null,bestMoveUci:uci,pv:[uci],depth:10});
const initial=new Chess().fen();
describe('independent review metric',()=>{
 it('does not confuse missing evaluation with equality',()=>{expect(engineValue({...evalOf(0,'e2e4'),scoreCp:null})).toBeNull();});
 it('counts loss from the correct side, and recognizes the engine best move',()=>{
  const next=tryPlayMove(initial,'e2e4')!.nextFen;
  const r=assessMove({fenBefore:initial,fenAfter:next,uci:'e2e4',before:[evalOf(40,'e2e4'),evalOf(28,'d2d4')],after:evalOf(-35,'e7e5'),book:false});expect(r.accuracy).toBe(100);expect(r.classification).toBe('best');expect(r.whiteAfterCp).toBe(35);
  const black=tryPlayMove(next,'a7a5')!.nextFen;
  const b=assessMove({fenBefore:next,fenAfter:black,uci:'a7a5',before:[evalOf(60,'e7e5'),evalOf(20,'c7c5')],after:evalOf(500,'d2d4'),book:false});expect(b.loss).toBe(560);expect(b.whiteBeforeCp).toBe(-60);expect(b.whiteAfterCp).toBe(500);expect(b.classification).toBe('blunder');
 });
 it('recognizes a delivered mate and avoids a fabricated zero',()=>{const b=new Chess();b.move('f3');b.move('e5');b.move('g4');const next=tryPlayMove(b.fen(),'d8h4')!.nextFen;const after=terminalEvaluation(next)!;expect(after.mateIn).toBe(0);expect(engineValue(after)).toBe(-10000);const r=assessMove({fenBefore:b.fen(),fenAfter:next,uci:'d8h4',before:[{...evalOf(0,'d8h4'),mateIn:1,scoreCp:null}],after,book:false});expect(r.accuracy).toBe(100);expect(r.whiteAfterCp).toBe(-10000);});
 it('only labels a known opening prefix',()=>{expect(knownBookPrefix(['e2e4','e7e5'])).toBe(true);expect(knownBookPrefix(['e2e4','a7a5'])).toBe(false);expect(moveAccuracy(200,-200)).toBeLessThan(moveAccuracy(200,180));expect(summarizeReview([],'w').accuracy).toBeNull();});
});
describe('verified Lichess packs',()=>{
 const puzzles=[400,600,800,1000,1200].flatMap(b=>JSON.parse(fs.readFileSync('public/data/lichess-'+b+'.json','utf8')) as AcademyPuzzle[]);
 it('contains 1000 unique valid authentic-format puzzles',()=>{expect(puzzles.length).toBe(1000);expect(new Set(puzzles.map(p=>p.id)).size).toBe(1000);for(const p of puzzles){let fen=puzzleStart(p)!;expect(fen).toBeTruthy();for(const m of p.solutionMovesUci){const move=tryPlayMove(fen,m);expect(move,p.id).not.toBeNull();fen=move!.nextFen;}}});
 it('plays automatic rival replies and does not finish a multi-move puzzle early',()=>{const p=puzzles.find(p=>p.solutionMovesUci.length>=3)!;let fen=puzzleStart(p)!;const one=puzzleStep(p,fen,0,p.solutionMovesUci[0])!;expect(one.correct).toBe(true);expect(one.done).toBe(false);expect(one.index).toBe(2);while(!one.done){let state=one;while(!state.done){state=puzzleStep(p,state.fen,state.index,p.solutionMovesUci[state.index])!;}expect(state.done).toBe(true);break;}});
});
describe('bot selector',()=>{it('sorts candidates, rejects missing and illegal moves',()=>{const bot={...ACADEMY_BOTS[7],errorProbability:0};expect(selectBotMoveFromCandidates(initial,bot,[evalOf(-100,'a2a3'),{...evalOf(0,'d2d4'),scoreCp:null},evalOf(500,'a1a8'),evalOf(50,'e2e4')],()=>0.99)?.uci).toBe('e2e4');});});
