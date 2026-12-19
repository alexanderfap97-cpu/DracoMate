import {describe, expect, it} from 'vitest';
import {Chess} from 'chess.js';
import {buildReview, reviewFrames} from '../services/reviewCoach.ts';
import {REVIEW_CATEGORIES} from '../services/gameReview.ts';
import type {AnalyzedMove} from '../types/index.ts';
function turn(fen: string, uci: string, bestLine: string[], replyLine: string[]): AnalyzedMove {
  const board = new Chess(fen),
    move = board.move(uci);
  return {
    fenBefore: fen,
    fenAfter: board.fen(),
    san: move.san,
    uci: move.lan,
    color: move.color,
    ply: 0,
    bestLine,
    replyLine,
    bestMoveUci: bestLine[0],
    bestMoveSan: null,
    evalAfterCp: null,
    evalBeforeCp: 0,
    cpLoss: 500,
    classification: 'blunder',
    mateBefore: null,
    mateAfter: null,
    pedagogicalNote: null,
  };
}
describe('revisión guiada', () => {
  it('demuestra el bloqueo legal que se perdió al avanzar el peón', () => {
    const board = new Chess();
    board.move('f3');
    board.move('e5');
    const m = turn(board.fen(), 'g4', ['e2e4', 'g8f6'], ['d8h4']);
    const result = buildReview({...m, mateAfter: -1}, ['g2g4', 'b8c6']);
    expect(result.why).toContain('Dh4#');
    expect(result.why).toContain('g3');
    expect(result.comparison).toContain('bloquear');
    expect(result.lines.defense.map((f) => f.move.lan)).toEqual(['e2e4', 'd8h4', 'g2g3']);
    expect(result.lines.game[1].move.lan).toBe('b8c6');
    expect(result.lines.played[1].targets).toContain('e1');
    expect(result.lines.best[0].move.before).toBe(m.fenBefore);
  });
  it('compara recapturas sin contar un intercambio igual como ganancia material', () => {
    const b = new Chess();
    b.move('e4');
    b.move('d5');
    const frames = reviewFrames(b.fen(), ['e4d5', 'd8d5', 'x', 'g1f3']);
    expect(frames).toHaveLength(2);
    expect(frames[0].balance).toBe(1);
    expect(frames[1].balance).toBe(0);
    expect(frames[1].note).toContain('recapturan');
  });
  it('distingue enroque, captura al paso y coronación con jaque', () => {
    const b = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']) b.move(san);
    expect(reviewFrames(b.fen(), ['e1g1'])[0].note).toContain('enrocan');
    expect(reviewFrames('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 25', ['e5d6'])[0].note).toContain('al paso');
    const promotion = reviewFrames('4k3/1P6/8/8/8/8/8/4K3 w - - 0 25', ['b7b8q'])[0];
    expect(promotion.balance).toBe(8);
    expect(promotion.note).toContain('dama con jaque');
  });
  it('usa el número de jugada del FEN con negras y detiene la línea al dar mate', () => {
    const b = new Chess();
    b.move('f3');
    b.move('e5');
    b.move('g4');
    const frames = reviewFrames(b.fen().replace(/ 2$/, ' 42'), ['d8h4', 'a2a3']);
    expect(frames).toHaveLength(1);
    expect(frames[0].label).toBe('42… Dh4#');
  });
  it('compara una segunda opción cuando la jugada coincide con la principal', () => {
    const m = turn(new Chess().fen(), 'e4', ['e2e4'], ['e7e5']);
    const review = buildReview({...m, classification: 'book', otherLine: ['d2d4', 'd7d5']});
    expect(review.lines.best).toHaveLength(0);
    expect(review.lines.other[0].label).toBe('1. d4');
    expect(review.why).toContain('centro');
    expect(review.reason).toContain('aperturas');
  });
  it('produce comentarios para las diez clasificaciones y tolera partidas antiguas', () => {
    const m = turn(new Chess().fen(), 'e4', ['e2e4'], []);
    for (const c of REVIEW_CATEGORIES) {
      const data = buildReview({...m, classification: c.id, replyLine: undefined, bestLine: undefined});
      expect(data.reason).toBeTruthy();
      expect(data.why).toContain('e4');
      expect(data.lines.played).toHaveLength(1);
    }
  });
  it('explica el ahogado sin inventar una respuesta', () => {
    const f = reviewFrames('7k/5K2/8/6Q1/8/8/8/8 w - - 0 42', ['g5g6', 'h8h7']);
    expect(f).toHaveLength(1);
    expect(f[0].note).toContain('Ahogado');
  });
});
