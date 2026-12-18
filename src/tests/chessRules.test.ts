import {describe, expect, it} from 'vitest';
import {
  findHangingPieces,
  getMaterialBalance,
  inspectGameStatus,
  isMoveMateInOne,
  isPromotionMove,
  isValidFen,
  parsePgnToMoves,
  tryPlayMove,
} from '../services/chessRules.ts';

describe('Reglas de ajedrez (chess.js)', () => {
  it('valida FENs correctos e inválidos', () => {
    expect(isValidFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(true);
    expect(isValidFen('8/8/8/p7/8/3K4/8/8 w - - 0 1')).toBe(false);
  });

  it('respeta enroque corto y captura al paso', () => {
    const castleFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';
    const castled = tryPlayMove(castleFen, {from: 'e1', to: 'g1'});
    expect(castled?.move.san).toBe('O-O');

    const epFen = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';
    const ep = tryPlayMove(epFen, {from: 'e5', to: 'd6'});
    expect(ep?.move.flags).toContain('e');
  });

  it('detecta promoción, jaque, jaque mate y ahogado', () => {
    const promoFen = '8/4P3/4k3/8/8/4K3/8/8 w - - 0 1';
    expect(isPromotionMove(promoFen, 'e7', 'e8')).toBe(true);
    expect(tryPlayMove(promoFen, {from: 'e7', to: 'e8', promotion: 'q'})?.move.san).toBe('e8=Q+');

    const mateFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    expect(isMoveMateInOne(mateFen, 'd1d8')).toBe(true);
    const afterMate = tryPlayMove(mateFen, 'd1d8')!;
    expect(inspectGameStatus(afterMate.nextFen).isCheckmate).toBe(true);

    const stalemateFen = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
    expect(inspectGameStatus(stalemateFen).isStalemate).toBe(true);
  });

  it('bloquea movimientos ilegales que dejan al rey en jaque', () => {
    const pinnedFen = '4k3/8/8/4r3/8/8/4N3/4K3 w - - 0 1';
    expect(tryPlayMove(pinnedFen, {from: 'e2', to: 'c3'})).toBeNull();
  });

  it('detecta piezas indefensas atacadas y calcula balance material', () => {
    const fen = '4k3/8/8/3n4/8/8/3Q4/4K3 w - - 0 1';
    const hangingBlack = findHangingPieces(fen, 'b');
    expect(hangingBlack.some((p) => p.square === 'd5' && p.type === 'n')).toBe(true);
    expect(getMaterialBalance(fen).diff).toBe(6);
  });

  it('parsea PGN completo correctamente', () => {
    const res = parsePgnToMoves('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5');
    expect(res.valid).toBe(true);
    expect(res.movesSan).toHaveLength(6);
    expect(res.fens).toHaveLength(7);
  });
});
