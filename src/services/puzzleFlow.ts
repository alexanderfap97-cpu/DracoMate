import type {AcademyPuzzle} from '../types/index.ts';
import {isMoveMateInOne,tryPlayMove} from './chessRules.ts';
export function puzzleStart(puzzle:AcademyPuzzle):string|null {
 return puzzle.setupMoveUci?tryPlayMove(puzzle.fen,puzzle.setupMoveUci)?.nextFen??null:puzzle.fen;
}
export function puzzleStep(puzzle:AcademyPuzzle,fen:string,step:number,uci:string){
 const played=tryPlayMove(fen,uci);
 if(!played)return null;
 const correct=played.uci===puzzle.solutionMovesUci[step]?.toLowerCase()||((puzzle.skill==='checkmate'||puzzle.acceptAnyMateInOne)&&played.move.san.endsWith('#'));
 if(!correct)return {correct:false,done:false,fen:played.nextFen,lastMove:played.move,index:step};
 if(step+1>=puzzle.solutionMovesUci.length||puzzle.acceptAnyMateInOne||played.move.san.endsWith('#'))return {correct:true,done:true,fen:played.nextFen,lastMove:played.move,index:step+1};
 const reply=tryPlayMove(played.nextFen,puzzle.solutionMovesUci[step+1]);
 if(!reply)throw new Error('La continuación del problema es inválida.');
 return {correct:true,done:step+2>=puzzle.solutionMovesUci.length,fen:reply.nextFen,lastMove:reply.move,index:step+2};
}

/** Validate manually imported positions before they can enter the interactive board. */
export function validatePuzzlePack(raw:unknown,limit=5000):AcademyPuzzle[]{
 if(!Array.isArray(raw))return [];
 const results:AcademyPuzzle[]=[],seen=new Set<string>();
 for(const p of raw.slice(0,limit)){
  if(!p||typeof p!=='object'||typeof p.id!=='string'||!p.id||seen.has(p.id)||typeof p.fen!=='string'||!Array.isArray(p.solutionMovesUci)||!p.solutionMovesUci.length||p.solutionMovesUci.length>40||!p.solutionMovesUci.every((m:unknown)=>typeof m==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))||typeof p.title!=='string'||typeof p.hint!=='string'||typeof p.explanation!=='string'||!Number.isFinite(p.rating)||!['vision','safety','threats','development','tactics','checkmate','endgames','strategy'].includes(p.skill))continue;
  try{
   let fen=puzzleStart(p);if(!fen)continue;
   const origin=fen;let valid=true;
   for(const m of p.solutionMovesUci){const played=tryPlayMove(fen,m);if(!played){valid=false;break;}fen=played.nextFen;}
   if(!valid||p.acceptAnyMateInOne&&!isMoveMateInOne(origin,p.solutionMovesUci[0]))continue;
   const sourceUrl=typeof p.sourceUrl==='string'&&/^https:\/\/lichess\.org\/(training\/)?[a-zA-Z0-9]+$/.test(p.sourceUrl)?p.sourceUrl:undefined;
   seen.add(p.id);results.push({...p,source:p.source==='lichess'?'lichess':'academy',sourceUrl,themes:Array.isArray(p.themes)?p.themes.filter((x:unknown)=>typeof x==='string'):[]});
  }catch{continue;}
 }
 return results;
}
