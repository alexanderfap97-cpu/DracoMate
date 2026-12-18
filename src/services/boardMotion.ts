import {tryPlayMove} from './chessRules.ts';
import type {PieceType} from '../types/index.ts';

/** Only animate actual adjacent legal transitions, never initial loads,
 * jumps in imported games, board flips, or unrelated puzzle positions. */
export function resolveBoardTransition(
  previousFen: string | null,
  currentFen: string,
  move: {from:string;to:string} | null,
  destinationType?: PieceType,
) {
  if (!previousFen || previousFen === currentFen || !move) return null;
  const ordinary=tryPlayMove(previousFen,move);
  if(ordinary?.nextFen===currentFen)return ordinary.move;
  if(destinationType && ['q','r','b','n'].includes(destinationType)){
    const promoted=tryPlayMove(previousFen,{...move,promotion:destinationType});
    if(promoted?.nextFen===currentFen)return promoted.move;
  }
  return null;
}
