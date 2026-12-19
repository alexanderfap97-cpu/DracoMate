import {strategicFacts} from './strategy.ts';
import type {MoveClassification, PieceColor} from '../types/index.ts';
import {
  PIECE_NAMES_ES,
  createChess,
  findHangingPieces,
  formatSanEs,
  tryPlayMove,
} from './chessRules.ts';

/**
 * Generates verifiable, rule-based Spanish pedagogical explanations for a played move
 * without inventing evaluations or calling external LLMs.
 */
export function explainPlayedMoveContext(
  fenBefore: string,
  moveUci: string,
  bestMoveUci: string | null,
  cpLoss: number | null,
  mateAfter: number | null,
): string | null {
  const played = tryPlayMove(fenBefore, moveUci);
  if (!played) return null;
  const {move, nextFen} = played;
  const color: PieceColor = move.color;
  const opp: PieceColor = color === 'w' ? 'b' : 'w';

  if (mateAfter !== null && mateAfter < 0 && cpLoss !== null && cpLoss >= 200) {
    return `Esta jugada permitió una red de jaque mate forzado. Comprueba siempre los jaques del rival antes de mover.`;
  }

  const chessAfter = createChess(nextFen);
  if (chessAfter.isCheckmate()) {
    return `Jaque mate. Has encerrado al rey rival sin escape posible.`;
  }

  // Check if the moved piece or another friendly piece was left hanging
  const hanging = findHangingPieces(nextFen, color);
  const movedPieceHanging = hanging.find((h) => h.square === move.to);
  if (movedPieceHanging && (cpLoss === null || cpLoss >= 90)) {
    const pieceName = PIECE_NAMES_ES[movedPieceHanging.type];
    return `Dejaste tu ${pieceName} en ${movedPieceHanging.square} sin defensa y ahora puede ser capturado por el rival.`;
  }
  if (hanging.length > 0 && cpLoss !== null && cpLoss >= 120) {
    const first = hanging[0];
    const pieceName = PIECE_NAMES_ES[first.type];
    return `Después de tu jugada, tu ${pieceName} en ${first.square} quedó indefenso frente a un ataque rival.`;
  }

  // Knight rim check
  if (move.piece === 'n' && ['a', 'h'].includes(move.to[0]) && cpLoss !== null && cpLoss >= 50) {
    return `Un caballo en el borde (${move.to}) controla como máximo cuatro casillas. Acercarlo al centro aumenta su influencia.`;
  }

  // Missed capture / better alternative hint if bestMoveUci exists
  if (bestMoveUci && bestMoveUci !== moveUci && cpLoss !== null && cpLoss >= 100) {
    const bestPlayed = tryPlayMove(fenBefore, bestMoveUci);
    if (bestPlayed?.move.captured) {
      const capName = PIECE_NAMES_ES[bestPlayed.move.captured];
      return `Había una opción más fuerte: capturar el ${capName} con ${formatSanEs(bestPlayed.move.san)} era la alternativa preferida por el motor; comprueba las recapturas.`;
    }
    const hangingOppBefore = findHangingPieces(fenBefore, opp);
    if (hangingOppBefore.length > 0 && bestPlayed) {
      return `Con ${formatSanEs(bestPlayed.move.san)} el motor encontró una mejor continuación. Comprueba si puedes aprovechar la pieza indefensa.`;
    }
    if (bestPlayed) {
      return `El motor prefiere ${formatSanEs(bestPlayed.move.san)} en esta posición; puedes revisar la variante en el tablero.`;
    }
  }

  // Praise clean development
  if (cpLoss !== null && cpLoss <= 15) {
    if (move.flags.includes('k') || move.flags.includes('q')) {
      return `Excelente enroque: pones al rey a salvo y activas la torre hacia el centro.`;
    }
    if (move.captured) {
      return `El motor aprueba esta captura. Comprueba qué ocurre si el adversario recaptura.`;
    }
    if ((move.piece === 'n' || move.piece === 'b') && ['c3', 'd3', 'e3', 'f3', 'c4', 'd4', 'e4', 'f4', 'c5', 'd5', 'e5', 'f5', 'c6', 'd6', 'e6', 'f6'].includes(move.to)) {
      return `Buen desarrollo activo: la pieza gana control sobre el centro del tablero.`;
    }
  }

  return strategicFacts(fenBefore,moveUci)[0]??null;
}

/**
 * Transparent, documented move classification thresholds based on real centipawn loss
 * and mate swings (Stockfish evaluation from mover's perspective).
 */
export function classifyMoveByCpLoss(
  cpLoss: number,
  wasMateBefore: boolean,
  isMateAllowedNow: boolean,
): MoveClassification {
  if (isMateAllowedNow && !wasMateBefore) return 'blunder';
  if (cpLoss <= 10) return 'best';
  if (cpLoss <= 45) return 'good';
  if (cpLoss <= 100) return 'inaccuracy';
  if (cpLoss <= 220) return 'mistake';
  return 'blunder';
}

export const CLASSIFICATION_LABELS_ES: Record<MoveClassification, string> = {
  brilliant: 'Brillante', great: 'Gran jugada', excellent: 'Excelente', book: 'Teoría', miss: 'Ocasión perdida',
  best: 'Mejor jugada',
  good: 'Buena',
  inaccuracy: 'Imprecisión',
  mistake: 'Error',
  blunder: 'Error grave',
};

export const CLASSIFICATION_SYMBOLS: Record<MoveClassification, string> = {
  brilliant: '!!', great: '!', excellent: '✓', book: '◈', miss: '×',
  best: '★',
  good: '✓',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
};
