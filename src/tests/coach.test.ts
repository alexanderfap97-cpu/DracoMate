import { it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { coach, explainAttempt } from '../services/coach.ts';
import { freshRoute } from '../services/route28.ts';
import type { SavedGameRecord, SkillProgress } from '../types/index.ts';
const good = {
  score: 5,
  total: 5,
  note: 'Mirar',
  error: 'Sin identificar',
  result: 'Tablas',
  date: '2026-12-21',
};
it('usa el diagnóstico hasta que hay evidencia reciente', () => {
  const stat: SkillProgress = {
    skill: 'endgames',
    attempts: 0,
    correct: 0,
    masteryScore: 0,
    lastPracticedAt: null,
    diagnostic: { total: 3, correct: 0, at: 1 },
  };
  expect(coach(freshRoute(), [stat], [], 'apertura').topic).toBe('final');
  stat.evidence = Object.fromEntries([1, 2, 3].map((i) => [i, { lastAt: 10, score: 1, sessions: 1 }]));
  expect(coach(freshRoute(), [stat], [], 'apertura').topic).toBe('apertura');
});
it('sube el nivel por constancia y propone pausa tras dos derrotas', () => {
  const r = { ...freshRoute(), history: [good, good] };
  expect(coach(r, [], [], 'defensa').level).toBe('medium');
  r.history = r.history.map((e) => ({ ...e, result: 'Derrota', error: 'Mate omitido' }));
  expect(coach(r, [], [], 'defensa')).toMatchObject({
    level: 'easy',
    topic: 'mate1',
    pace: expect.stringContaining('Descansa'),
  });
});
it('ignora las partidas importadas y usa los errores propios analizados', () => {
  const game = {
    playerColor: 'w',
    opponentType: 'bot',
    movesSan: ['e4'],
    analyzedMoves: [
      {
        color: 'w',
        classification: 'mistake',
        learningSkill: 'development',
        bestMoveUci: 'd2d4',
        uci: 'e2e4',
      },
    ],
  } as SavedGameRecord;
  expect(coach(freshRoute(), [], [game], 'defensa').topic).toBe('apertura');
  expect(coach(freshRoute(), [], [{ ...game, opponentType: 'imported' }], 'defensa').topic).toBe(
    'defensa',
  );
});
it('identifica una réplica legal de mate, captura y ahogado', () => {
  const c = new Chess();
  for (const m of ['f3', 'e5', 'g4']) c.move(m);
  expect(explainAttempt(c.fen(), 'g4', 'safety')).toContain('Dh4#');
  expect(explainAttempt('4k3/8/8/8/4q3/8/4R3/6K1 b - - 0 1', 'e2', 'tactics')).toContain('torre en e2');
  expect(explainAttempt('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1', 'g6', 'checkmate')).toContain('ahogado');
});
