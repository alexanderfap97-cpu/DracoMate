import {describe, expect, it} from 'vitest';
import {Chess} from 'chess.js';
import {learningFocus, recommendLesson, choosePracticePuzzles} from '../services/learning.ts';
import {positionCoach} from '../services/positionCoach.ts';
import {PUBLISHED_LESSONS as lessons} from '../curriculum/lessons.ts';
import {PLACEMENT_QUESTIONS as questions} from '../data/placement.ts';
import {skillToFilter} from '../services/trainingDeck.ts';
import type {SkillProgress} from '../types/index.ts';

function profile(dev: number, tactics: number): SkillProgress[] {
  return (['development', 'tactics'] as const).map((skill, i) => ({
    skill,
    attempts: 0,
    correct: 0,
    lastPracticedAt: null,
    masteryScore: 0,
    diagnostic: {at: 100, correct: [dev, tactics][i], total: 4},
  }));
}
function next(stats: SkillProgress[]) {
  return recommendLesson(lessons, new Map(), learningFocus(stats, []).skill, stats).id;
}
describe('Decisiones de apertura y cálculo', () => {
  it('distingue perfiles con la misma puntuación y permite saltar a cálculo avanzado', () => {
    expect(next([])).toBe('workshop-development');
    expect(next(profile(1, 4))).toBe('workshop-development');
    expect(next(profile(2, 4))).toBe('workshop-initiative');
    expect(next(profile(4, 1))).toBe('real-fork');
    expect(next(profile(4, 4))).toBe('real-discovered');
    expect(skillToFilter('development')).toBe('apertura');
    expect(lessons.some((l) => l.id === 'workshop-mobility')).toBe(false);
  });
  it('las nuevas decisiones sacan una pieza menor y cumplen su cometido', () => {
    const lesson = lessons.find((l) => l.id === 'workshop-initiative')!;
    const targets = ['d5', 'e5', 'c3', 'e4', 'f6'] as const;
    for (const [i, ex] of lesson.exercises.entries()) {
      const b = new Chess(ex.fen),
        m = b.move(ex.solutions[0]);
      expect(['b', 'n']).toContain(m.piece);
      expect(b.attackers(targets[i], m.color)).toContain(m.to);
    }
  });
  it('ninguna retirada aceptada del caballo lo deja capturable', () => {
    const q = questions.find((q) => q.id === 'pl-03')!;
    const b = new Chess(q.fen);
    const safe = b
      .moves({square: 'e5', verbose: true})
      .filter((m) => !new Chess(m.after).isAttacked(m.to, 'b'));
    expect(q.solutions.sort()).toEqual(safe.map((m) => m.lan).sort());
  });
  it('Varkhan distingue la posición, el turno y la experiencia', () => {
    const b = new Chess();
    b.move('e4');
    b.move('e5');
    expect(positionCoach(b.fen(), 'w', profile(0, 4))).toContain('b1');
    const f = questions.find((q) => q.id === 'pl-03')!.fen;
    expect(positionCoach(f, 'w', [])).toContain('e5');
    expect(positionCoach(f, 'b', [])).toContain('Mientras');
    expect(positionCoach(questions.find((q) => q.id === 'pl-12')!.fen, 'w', [])).toContain('mate en una');
    b.move('Nf3');
    b.move('Nc6');
    expect(positionCoach(b.fen(), 'w', profile(4, 1))).toContain('captura');
  });
});
