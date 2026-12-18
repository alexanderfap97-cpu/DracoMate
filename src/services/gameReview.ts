import {Chess} from 'chess.js';
import type {AnalyzedMove, EngineEvaluation, MoveClassification, PieceColor} from '../types/index.ts';
import {tryPlayMove} from './chessRules.ts';

export const REVIEW_VERSION = 2;
export const REVIEW_CATEGORIES: {id: MoveClassification; label: string; symbol: string; color: string}[] = [
  {id:'brilliant',label:'Brillante',symbol:'!!',color:'#73DDD1'},
  {id:'great',label:'Gran jugada',symbol:'!',color:'#91BFF6'},
  {id:'best',label:'Mejor jugada',symbol:'★',color:'#B9DA79'},
  {id:'excellent',label:'Excelente',symbol:'✓',color:'#91D4A3'},
  {id:'good',label:'Buena',symbol:'·',color:'#C4D2B6'},
  {id:'book',label:'Teoría',symbol:'◈',color:'#D8BA8B'},
  {id:'inaccuracy',label:'Imprecisión',symbol:'?!',color:'#EBC36A'},
  {id:'mistake',label:'Error',symbol:'?',color:'#F19D63'},
  {id:'miss',label:'Ocasión perdida',symbol:'×',color:'#F48E91'},
  {id:'blunder',label:'Error grave',symbol:'??',color:'#F66C80'},
];

// A small, explicit local repertoire. Labels indicate only these documented
// introductory lines, not access to a proprietary opening database.
const BOOK = ['e2e4 e7e5 g1f3 b8c6 f1c4 f8c5','e2e4 e7e5 g1f3 b8c6 f1b5','e2e4 c7c5 g1f3 d7d6','e2e4 c7c6 d2d4 d7d5','e2e4 e7e6 d2d4 d7d5','d2d4 d7d5 c2c4','d2d4 g8f6 c2c4','g1f3 d7d5 d2d4','c2c4 e7e5'];
export function knownBookPrefix(moves: string[]): boolean {
 const prefix = moves.join(' ');
 return moves.length > 0 && BOOK.some(line => line === prefix || line.startsWith(prefix+' '));
}
export function engineValue(ev: EngineEvaluation | undefined): number | null {
 if (!ev) return null;
 if (ev.mateIn !== null) return ev.mateIn > 0 ? 10000-Math.min(99,ev.mateIn) : -10000+Math.min(99,Math.abs(ev.mateIn));
 return Number.isFinite(ev.scoreCp) ? ev.scoreCp : null;
}
export function terminalEvaluation(fen: string): EngineEvaluation | null {
 const c=new Chess(fen);
 if (c.isCheckmate()) return {depth:0,scoreCp:null,mateIn:0,bestMoveUci:'',pv:[]};
 if (c.isDraw()) return {depth:0,scoreCp:0,mateIn:null,bestMoveUci:'',pv:[]};
 return null;
}
// Independent educational metric: win-chance loss with a transparent logistic curve.
// It is not Chess.com's accuracy formula or an Elo estimate.
export function winChance(cp:number):number { return 100/(1+Math.exp(-Math.max(-2200, Math.min(2200,cp))/290)); }
export function moveAccuracy(before:number,after:number):number {return Math.max(0,100-2*Math.max(0,winChance(before)-winChance(after)));}
export function assessMove(input:{fenBefore:string;fenAfter:string;uci:string;before:EngineEvaluation[];after:EngineEvaluation;book:boolean}):{loss:number;accuracy:number;classification:MoveClassification;whiteBeforeCp:number|null;whiteAfterCp:number|null;whiteBeforeMate:number|null;whiteAfterMate:number|null} {
 const {fenBefore,fenAfter,uci,before,after,book}=input;
 const best=before[0], bestValue=engineValue(best), afterValue=engineValue(after);
 if (bestValue===null || afterValue===null || !best?.bestMoveUci || !tryPlayMove(fenBefore,best.bestMoveUci)) throw new Error('Stockfish no devolvió una evaluación completa y verificable.');
 const color=new Chess(fenBefore).turn(), sign=color==='w'?1:-1;
 const played=tryPlayMove(fenBefore,uci);
 if (!played || played.nextFen!==fenAfter) throw new Error('La jugada guardada no coincide con la posición.');
 const mateDelivered=new Chess(fenAfter).isCheckmate();
 const correct=uci===best.bestMoveUci||mateDelivered;
 const actual=-afterValue;
 const effective=correct?bestValue:actual;
 const loss=Math.max(0,bestValue-effective);
 const gap=engineValue(before[1]);
 const unique=gap!==null&&bestValue-gap>=140;
 const reply=after.bestMoveUci?tryPlayMove(fenAfter,after.bestMoveUci):null;
 const sacrifice=played.move.piece!=='p'&&played.move.piece!=='k'&&!played.move.captured&&reply?.move.to===played.move.to&&Boolean(reply.move.captured);
 const lostMate=best.mateIn!==null&&best.mateIn>0&&!(after.mateIn!==null&&after.mateIn<0)&&!mateDelivered;
 const newForcedMate=after.mateIn!==null&&after.mateIn>0&&(best.mateIn===null||best.mateIn>0);
 const chanceLoss=winChance(bestValue)-winChance(actual);
 let classification:MoveClassification;
 if(correct&&unique&&sacrifice&&bestValue>=0&&!mateDelivered&&afterValue<=30) classification='brilliant';
 else if(correct&&unique&&!book) classification='great';
 else if(book&&loss<=45) classification='book';
 else if(correct||loss<=10) classification='best';
 else if(newForcedMate) classification='blunder';
 else if(lostMate||(bestValue>=150&&actual<50&&chanceLoss>=18)) classification='miss';
 else if(loss<=25) classification='excellent';
 else if(loss<=45||chanceLoss<=3) classification='good';
 else if(loss<=100||chanceLoss<=9) classification='inaccuracy';
 else if(loss<=220||chanceLoss<=20) classification='mistake';
 else classification='blunder';
 return {loss,accuracy:moveAccuracy(bestValue,effective),classification,
  whiteBeforeCp:best.scoreCp===null?null:best.scoreCp*sign,
  whiteAfterCp:mateDelivered?sign*10000:after.scoreCp===null?null:-after.scoreCp*sign,
  whiteBeforeMate:best.mateIn===null?null:best.mateIn*sign,
  whiteAfterMate:mateDelivered?null:after.mateIn===null?null:-after.mateIn*sign};
}
export function summarizeReview(moves:AnalyzedMove[],color:PieceColor) {
 const own=moves.filter(m=>m.color===color&&m.classification!==null&&m.reviewVersion===REVIEW_VERSION&&typeof m.accuracy==='number');
 const counts=Object.fromEntries(REVIEW_CATEGORIES.map(c=>[c.id,0])) as Record<MoveClassification,number>;
 for(const m of own) counts[m.classification!]++;
 return {counts,accuracy:own.length?own.reduce((a,m)=>a+(m.accuracy??0),0)/own.length:null,analyzed:own.length};
}
