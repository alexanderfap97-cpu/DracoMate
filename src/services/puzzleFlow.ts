import type {AcademyPuzzle} from '../types/index.ts';
import {isMoveMateInOne,tryPlayMove} from './chessRules.ts';
export function puzzleStart(puzzle:AcademyPuzzle):string|null {
 return puzzle.setupMoveUci?tryPlayMove(puzzle.fen,puzzle.setupMoveUci)?.nextFen??null:puzzle.fen;
}
export function puzzleStep(puzzle:AcademyPuzzle,fen:string,step:number,uci:string){
 const played=tryPlayMove(fen,uci);
 if(!played)return null;
 const correct=played.uci===puzzle.solutionMovesUci[step]?.toLowerCase()||(step===0&&puzzle.acceptAnyMateInOne&&isMoveMateInOne(fen,played.uci));
 if(!correct)return {correct:false,done:false,fen:played.nextFen,lastMove:played.move,index:step};
 if(step+1>=puzzle.solutionMovesUci.length||puzzle.acceptAnyMateInOne)return {correct:true,done:true,fen:played.nextFen,lastMove:played.move,index:step+1};
 const reply=tryPlayMove(played.nextFen,puzzle.solutionMovesUci[step+1]);
 if(!reply)throw new Error('La continuación del problema es inválida.');
 return {correct:true,done:step+2>=puzzle.solutionMovesUci.length,fen:reply.nextFen,lastMove:reply.move,index:step+2};
}
