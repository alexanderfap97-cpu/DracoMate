import {describe, it, expect} from 'vitest';
import {Chess} from 'chess.js';
import {readFileSync} from 'node:fs';
import {
  mixedDeck,
  makeDeck,
  matching,
  practiceDeck,
  trainingCatalog,
  TOPICS,
  unseen,
  positionKey,
  explainTrainingMate,
} from '../services/trainingDeck.ts';
import {puzzleStart, puzzleStep} from '../services/puzzleFlow.ts';
import {ACADEMY_PUZZLES} from '../data/puzzles.ts';
import type {AcademyPuzzle} from '../types/index.ts';

const pack: AcademyPuzzle[] = [400, 600, 800, 1000, 1200].flatMap((b) =>
  JSON.parse(readFileSync('public/data/lichess-' + b + '.json', 'utf8')),
);
import {files} from '../services/trainingPacks.ts';
const extras = files.map(({group, path, size}) => {
  const rows = JSON.parse(readFileSync('public' + path, 'utf8'));
  if (rows.length !== size) throw Error(path);
  return {group, rows};
});
const catalog = trainingCatalog(pack, [], extras);
describe('Entrenar sin repeticiones', () => {
  it('usa la posición tras el primer movimiento de Lichess y distingue los tres niveles de mate', () => {
    expect(catalog).toHaveLength(10000);
    expect(new Set(catalog.map((p) => p.key.split(' ')[0])).size).toBe(10000);
    expect(new Set(catalog.map((p) => p.id)).size).toBe(10000);
    expect(TOPICS.map(([key]) => matching(catalog, key, 'all').length)).toEqual([
      10000, 400, 1600, 1800, 1200, 1800, 1400, 1800,
    ]);
    expect(new Set(catalog.map((p) => p.key)).size).toBe(catalog.length);
    expect([
      matching(catalog, 'mate1', 'all').length,
      matching(catalog, 'mate2', 'all').length,
      matching(catalog, 'mate3', 'all').length,
    ]).toEqual([1600, 1800, 1200]);
    for (const p of catalog) {
      const fen = puzzleStart(p)!;
      expect(p.key, p.id).toBe(positionKey(fen));
      const b = new Chess(fen);
      const opponent = b.turn() === 'w' ? 'b' : 'w';
      expect(b.isAttacked(b.findPiece({type: 'k', color: opponent})[0], b.turn()), p.id).toBe(false);
      for (const m of p.solutionMovesUci) b.move(m);
      expect(b.isCheckmate(), p.id).toBe(Boolean(p.mate));
      if (p.mate) expect(p.solutionMovesUci.length, p.id).toBe(2 * p.mate - 1);
    }
  }, 60000);
  it('abre la práctica con desarrollo y táctica adaptados, sin perder el resto', () => {
    const deck = mixedDeck(catalog, []);
    expect(deck.slice(0, 10).map((p) => p.topic)).toEqual(Array(5).fill(['apertura', 'tactica']).flat());
    expect(deck.slice(0, 10).every((p) => p.rating < 800)).toBe(true);
    expect(new Set(deck.map((p) => p.key)).size).toBe(10000);
  });
  it('no recicla el banco, incluso después de cambiar de tema, nivel o modo', () => {
    const history = new Set<string>();
    for (const [filter] of TOPICS.slice(1)) {
      for (const difficulty of ['hard', 'medium', 'easy']) {
        const queue = makeDeck(unseen(matching(catalog, filter, difficulty), history, []));
        expect(queue.length).toBeGreaterThan(0);
        for (const p of queue) {
          expect(history.has(p.key)).toBe(false);
          history.add(p.key);
        }
        expect(unseen(matching(catalog, filter, difficulty), history, [])).toEqual([]);
      }
    }
    expect(history.size).toBe(catalog.length);
    expect(practiceDeck(unseen(catalog, history, []), 'checkmate', [])).toEqual([]);
  });
  it('reconoce el mismo tablero en importaciones, ignora contadores y excluye aciertos antiguos', () => {
    const copy = {
      ...pack[0],
      id: 'otra-copia',
      fen: puzzleStart(pack[0])!.split(' ').slice(0, 4).join(' ') + ' 3 72',
      setupMoveUci: undefined,
    };
    const result = trainingCatalog(pack, [copy], extras);
    expect(result.length).toBe(catalog.length);
    expect(unseen(result, new Set(), [pack[0].id])).toHaveLength(catalog.length - 1);
    expect(makeDeck(catalog, catalog[0].key, () => 0.99999)[0].key).not.toBe(catalog[0].key);
  });
  it('cada defensa nueva permite una única respuesta que evita el mate inmediato', () => {
    const defense = catalog.filter((p) => p.defensive);
    expect(defense).toHaveLength(269);
    for (const p of defense) {
      const b = new Chess(p.fen);
      const safe = b
        .moves({verbose: true})
        .filter((m) => !new Chess(m.after).moves().some((s) => s.endsWith('#')));
      expect(
        safe.map((m) => m.lan),
        p.id,
      ).toEqual(p.solutionMovesUci);
    }
  }, 60000);
  it('acepta todos los remates legales y continúa la secuencia hasta la última jugada', () => {
    const q = ACADEMY_PUZZLES.find((p) => p.id === 'ac-puz-11')!;
    const alt = puzzleStep(q, q.fen, 0, 'e7e8')!;
    expect(alt.done && alt.correct).toBe(true);
    expect(explainTrainingMate(alt.fen)).toContain('g8');
    for (const p of catalog.filter((p) => p.mate === 2 || p.mate === 3)) {
      let fen = puzzleStart(p)!;
      for (let i = 0; i < p.solutionMovesUci.length; i += 2) {
        const o = puzzleStep(p, fen, i, p.solutionMovesUci[i])!;
        expect(o.correct).toBe(true);
        expect(o.done).toBe(i === p.solutionMovesUci.length - 1);
        fen = o.fen;
      }
    }
  }, 60000);
});
