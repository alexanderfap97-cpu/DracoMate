import { coach } from '../services/coach.ts';
import { describe, it, expect } from 'vitest';
import { advance, days, freshRoute, goal, passed, record, validRoute } from '../services/route28.ts';
import { PUBLISHED_LESSONS } from '../curriculum/lessons.ts';
const entry = {
  note: 'Revisar jaques',
  result: 'Tablas',
  date: '2026-12-21',
  error: 'Reloj',
  score: 0,
  total: 0,
};
describe('Ruta de 28 días', () => {
  it('vincula las 28 sesiones a lecciones reales y exige cuatro pruebas', () => {
    let r = freshRoute();
    expect(days).toHaveLength(28);
    for (let d = 0; d < 28; d++) {
      expect(PUBLISHED_LESSONS.some((l) => l.id === days[d][1])).toBe(true);
      expect(passed(r)).toBe(false);
      for (let i = 0; i < goal(d); i++) r = record(r, String(i), i < 8);
      expect(passed(r)).toBe(true);
      r = advance(r, entry);
      expect(validRoute(r)).toBe(true);
    }
    expect(r.history.filter((e) => e.total === 10)).toHaveLength(4);
    expect(record(r, 'extra', true)).toBe(r);
  });
  it('conserva el primer intento y no aprueba con siete', () => {
    let r = { ...freshRoute(), history: Array(6).fill(entry) };
    for (let i = 0; i < 10; i++) r = record(r, String(i), i < 7);
    expect(advance(r, entry)).toBe(r);
    expect(passed(r)).toBe(false);
    expect(record(record(freshRoute(), 'x', false), 'x', true).attempts).toEqual([
      { key: 'x', ok: false },
    ]);
  });
  it('adapta el refuerzo si regala piezas y admite copias antiguas', () => {
    expect(
      coach(
        { ...freshRoute(), history: [{ ...entry, lost: 2, total: 5, score: 5 }] },
        [],
        [],
        'apertura',
      ),
    ).toMatchObject({ topic: 'defensa', level: 'easy' });
    expect(validRoute(undefined)).toBe(true);
    expect(validRoute({ ...freshRoute(), history: Array(29).fill(entry) })).toBe(false);
  });
});
