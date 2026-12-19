import {describe, expect, it} from 'vitest';
import {evalToWhiteSharePct, formatEvalScore} from '../components/chess/EvalBar.tsx';
import {ACADEMY_BOTS} from '../data/bots.ts';
import {
  selectBotMoveFromCandidates,
  shouldBotAcceptDraw,
  shouldBotResign,
} from '../engine/botSelector.ts';
import type {EngineEvaluation} from '../types/index.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function makeEval(
  bestMoveUci: string,
  scoreCp: number | null,
  mateIn: number | null = null,
): EngineEvaluation {
  return {
    depth: 12,
    scoreCp,
    mateIn,
    bestMoveUci,
    pv: [bestMoveUci],
  };
}

describe('EvalBar helpers', () => {
  it('calcula correctamente el porcentaje de la barra y la etiqueta legible', () => {
    expect(evalToWhiteSharePct(0, null)).toBe(50);
    expect(evalToWhiteSharePct(null, null)).toBe(50);
    expect(evalToWhiteSharePct(400, null)).toBeGreaterThan(75);
    expect(evalToWhiteSharePct(-400, null)).toBeLessThan(25);
    expect(evalToWhiteSharePct(0, 3)).toBe(97);
    expect(evalToWhiteSharePct(0, -2)).toBe(3);

    expect(formatEvalScore(0, null)).toBe('0.0');
    expect(formatEvalScore(150, null)).toBe('+1.5');
    expect(formatEvalScore(-230, null)).toBe('-2.3');
    expect(formatEvalScore(null, 4)).toBe('M4');
    expect(formatEvalScore(null, -1)).toBe('-M1');
  });
});

describe('Selector de bots y decisiones de rendición/tablas', () => {
  const sampleBot = ACADEMY_BOTS[0];

  it('no se rinde por una sola mala jugada y sí tras 3 consecutivas bajo su umbral', () => {
    const losing = makeEval('e2e4', sampleBot.resignThresholdCp - 100);
    expect(shouldBotResign(sampleBot, losing, 0)).toBe(false);
    expect(shouldBotResign(sampleBot, losing, 2)).toBe(false);
    expect(shouldBotResign(sampleBot, losing, 3)).toBe(true);
    expect(shouldBotResign(sampleBot, makeEval('e2e4', 50), 5)).toBe(false);
  });

  it('evalúa ofertas de tablas según el rango configurado del bot', () => {
    expect(shouldBotAcceptDraw(sampleBot, makeEval('e2e4', sampleBot.drawAcceptRangeCp - 10))).toBe(true);
    expect(shouldBotAcceptDraw(sampleBot, makeEval('e2e4', sampleBot.drawAcceptRangeCp + 300))).toBe(false);
    expect(shouldBotAcceptDraw(sampleBot, null)).toBe(false);
  });

  it('elige únicamente candidatos legales y devuelve null si no hay movimientos válidos', () => {
    expect(selectBotMoveFromCandidates(START_FEN, sampleBot, [])).toBeNull();
    expect(
      selectBotMoveFromCandidates(START_FEN, sampleBot, [makeEval('e2e5', 100)]),
    ).toBeNull();

    const picked = selectBotMoveFromCandidates(START_FEN, sampleBot, [
      makeEval('e2e4', 35),
      makeEval('d2d4', 25),
      makeEval('g1f3', 20),
    ],()=>.99);
    expect(picked).not.toBeNull();
    expect(['e2e4', 'd2d4', 'g1f3']).toContain(picked?.uci);
  });
});
