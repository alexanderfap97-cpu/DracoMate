import {describe, expect, it} from 'vitest';
import {PUBLISHED_LESSONS} from '../curriculum/lessons.ts';
import {CURRICULUM_UNITS} from '../curriculum/units.ts';
import {GUIDED_GAMES} from '../data/guidedGames.ts';
import {PLACEMENT_QUESTIONS} from '../data/placement.ts';
import {ACADEMY_PUZZLES} from '../data/puzzles.ts';
import {isValidFen, tryPlayMove} from '../services/chessRules.ts';
import {getDragonRank} from '../services/gamification.ts';
import {classifyMoveByCpLoss} from '../services/pedagogy.ts';
import {createReviewItem, scheduleNextReview} from '../services/spacedRepetition.ts';

describe('Integridad del currículo y servicios pedagógicos', () => {
  it('declara las 12 unidades y asegura al menos 5 ejercicios distintos por lección publicada', () => {
    expect(CURRICULUM_UNITS).toHaveLength(12);
    for (const lesson of PUBLISHED_LESSONS) {
      expect(lesson.exercises.length).toBeGreaterThanOrEqual(5);
      const uniqueFens = new Set(lesson.exercises.map((e) => e.fen));
      expect(uniqueFens.size).toBe(lesson.exercises.length);
      for (const ex of lesson.exercises) {
        expect(isValidFen(ex.fen)).toBe(true);
        expect(ex.hints).toHaveLength(5);
      }
    }
  });

  it('valida problemas de la academia sin etiquetarlos falsamente como Lichess', () => {
    const ids = new Set<string>();
    for (const p of ACADEMY_PUZZLES) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(p.source).toBe('academy');
      expect(tryPlayMove(p.fen, p.solutionMovesUci[0])).not.toBeNull();
    }
  });

  it('valida todas las posiciones de evaluación inicial y partidas guiadas', () => {
    expect(PLACEMENT_QUESTIONS.length).toBeGreaterThanOrEqual(15);
    for (const q of PLACEMENT_QUESTIONS) {
      expect(isValidFen(q.fen)).toBe(true);
      expect(tryPlayMove(q.fen, q.solutions[0])).not.toBeNull();
    }
    expect(GUIDED_GAMES.length).toBeGreaterThanOrEqual(12);
    expect(PUBLISHED_LESSONS.length).toBeGreaterThanOrEqual(28);
  });

  it('programa repetición espaciada en intervalos 1, 3, 7, 14 y 30 días', () => {
    let item = createReviewItem({
      id: 'test-1',
      itemType: 'puzzle',
      refId: 'ac-puz-01',
      skill: 'checkmate',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionUci: 'd1d8',
      prompt: 'Mate',
      explanation: 'Rd8#',
    });
    const intervals: number[] = [];
    for (let i = 0; i < 5; i++) {
      item = scheduleNextReview(item, true);
      intervals.push(item.intervalDays);
    }
    expect(intervals).toEqual([1, 3, 7, 14, 30]);
    expect(scheduleNextReview(item, false).intervalDays).toBe(0);
    expect(scheduleNextReview(item, false,false,1000).dueAt).toBe(601000);
  });

  it('clasifica movimientos por pérdida de centipeones y calcula rangos de dragón', () => {
    expect(classifyMoveByCpLoss(0, false, false)).toBe('best');
    expect(classifyMoveByCpLoss(30, false, false)).toBe('good');
    expect(classifyMoveByCpLoss(80, false, false)).toBe('inaccuracy');
    expect(classifyMoveByCpLoss(150, false, false)).toBe('mistake');
    expect(classifyMoveByCpLoss(300, false, false)).toBe('blunder');
    expect(classifyMoveByCpLoss(10, false, true)).toBe('blunder');

    expect(getDragonRank(0).current.name).toBe('Huevo de dragón');
    expect(getDragonRank(3500).current.name).toBe('Maestro dragón');
  });
});
