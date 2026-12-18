import {describe, expect, it} from 'vitest';
import {
  formatSanEs,
  localizeNotationTextEs,
  parsePgnToMoves,
  spanishPgnToEnglishPgn,
} from '../services/chessRules.ts';

describe('Notación algebraica en español y símbolos', () => {
  it('convierte jugadas individuales SAN inglesas a español con símbolos', () => {
    expect(formatSanEs('Nf3')).toBe('♘ Cf3');
    expect(formatSanEs('Bc4')).toBe('♗ Ac4');
    expect(formatSanEs('Qxf7#')).toBe('♕ Dxf7#');
    expect(formatSanEs('Rfe1')).toBe('♖ Tfe1');
    expect(formatSanEs('Kd2')).toBe('♔ Rd2');
    expect(formatSanEs('e8=Q')).toBe('e8=♕D');
    expect(formatSanEs('axb8=N+')).toBe('axb8=♘C+');
    expect(formatSanEs('O-O')).toBe('O-O');
    expect(formatSanEs('O-O-O')).toBe('O-O-O');
    expect(formatSanEs('e4')).toBe('e4');
    expect(formatSanEs('exd5')).toBe('exd5');
  });

  it('admite modo sin símbolo figurino cuando se requiere solo letra española', () => {
    expect(formatSanEs('Nf3', false)).toBe('Cf3');
    expect(formatSanEs('Qxh7+', false)).toBe('Dxh7+');
    expect(formatSanEs('Rxe8#', false)).toBe('Txe8#');
    expect(formatSanEs('e8=Q', false)).toBe('e8=D');
  });

  it('localiza textos pedagógicos sin alterar palabras en español ni etiquetas N1-N4', () => {
    expect(
      localizeNotationTextEs('Juega Qxh5 o Qe8# tras 2... Nc6. Revisa N1 y N4.'),
    ).toBe('Juega ♕ Dxh5 o ♕ De8# tras 2... ♘ Cc6. Revisa N1 y N4.');
    expect(localizeNotationTextEs('¡e8=Q! Decide la partida.')).toBe(
      '¡e8=♕D! Decide la partida.',
    );
    expect(
      localizeNotationTextEs('Con Bb5+ y Rad1 dominas; no regales tu Dama ni Torre.'),
    ).toBe('Con ♗ Ab5+ y ♖ Tad1 dominas; no regales tu Dama ni Torre.');
  });

  it('convierte y parsea PGN escrito en español con y sin símbolos', () => {
    const pgnConSimbolos = '1. e4 e5 2. ♘ Cf3 ♘ Cc6 3. ♗ Ac4 ♗ Ac5 4. O-O ♘ Cf6';
    expect(spanishPgnToEnglishPgn(pgnConSimbolos)).toBe(
      '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6',
    );
    const parsed = parsePgnToMoves(pgnConSimbolos);
    expect(parsed.valid).toBe(true);
    expect(parsed.movesSan).toHaveLength(8);
    expect(parsed.movesSan[2]).toBe('Nf3');
    expect(formatSanEs(parsed.movesSan[2])).toBe('♘ Cf3');

    const pgnSoloEspanol = '1. e4 e5 2. Dh5 g6 3. Dxe5+';
    const parsed2 = parsePgnToMoves(pgnSoloEspanol);
    expect(parsed2.valid).toBe(true);
    expect(parsed2.movesSan[4]).toBe('Qxe5+');
    expect(formatSanEs(parsed2.movesSan[4])).toBe('♕ Dxe5+');
  });

  it('conserva cabeceras PGN sin modificar nombres propios', () => {
    const withHeaders = '[White "David"]\n[Black "Carlos"]\n\n1. e4 e5 2. Cf3 Cc6';
    const converted = spanishPgnToEnglishPgn(withHeaders);
    expect(converted).toContain('[White "David"]');
    expect(converted).toContain('[Black "Carlos"]');
    expect(converted).toContain('2. Nf3 Nc6');
  });
});
