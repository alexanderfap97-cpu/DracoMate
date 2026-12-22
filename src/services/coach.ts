import { Chess } from 'chess.js';
import { criticalSkill, keyMistakes } from './learning.ts';
import { formatSanEs, PIECE_NAMES_ES, PIECE_VALUES } from './chessRules.ts';
import { days, type Route } from './route28.ts';
import type { ThemeFilter } from './trainingDeck.ts';
import type { SkillKey, SkillProgress, SavedGameRecord } from '../types/index.ts';

const exercises: Record<SkillKey, [ThemeFilter, string, string]> = {
  vision: [
    'defensa',
    'u1-l1',
    'Señala una pieza de cada bando que nadie defienda. ¿Puede capturarla el rival?',
  ],
  safety: [
    'defensa',
    'u1-l3',
    'Imagina que ya moviste. ¿Qué pieza queda al alcance de un peón o caballo rival?',
  ],
  threats: [
    'defensa',
    'u2-l1',
    'Imagina que pasas el turno. Encuentra el jaque o la captura más peligrosa del rival.',
  ],
  development: [
    'apertura',
    'u3-l3',
    'Elige un caballo o alfil de la primera fila. Busca una salida segura que controle el centro.',
  ],
  tactics: [
    'tactica',
    'real-fork',
    'Busca dos objetivos que puedas atacar a la vez. Comprueba si el rival puede capturar al atacante.',
  ],
  checkmate: [
    'mate1',
    'u9-l1',
    'Antes de dar jaque, señala cada salida del rey y comprueba si puede bloquear o capturar.',
  ],
  endgames: [
    'final',
    'u10-l1',
    'Cuenta cuántos turnos necesita el peón para coronar. ¿Llega el rey a tiempo?',
  ],
  strategy: [
    'tactica',
    'u7-l1',
    'Compara el material que queda después de cada recaptura. ¿A quién favorece el cambio?',
  ],
};
const journal: Record<string, SkillKey> = {
  'Pieza suelta': 'safety',
  'Amenaza ignorada': 'threats',
  'Mate omitido': 'checkmate',
  Desarrollo: 'development',
  Final: 'endgames',
};
export function coach(
  r: Route,
  stats: SkillProgress[],
  games: SavedGameRecord[],
  fallback: ThemeFilter,
) {
  const recent = r.history.slice(-4);
  const last = recent.at(-1);
  const weights = new Map<SkillKey, { points: number; reasons: string[] }>();
  function add(skill: SkillKey, points: number, reason: string) {
    const value = weights.get(skill) ?? { points: 0, reasons: [] };
    value.points += points;
    value.reasons.push(reason);
    weights.set(skill, value);
  }
  for (const stat of stats) {
    const samples = Object.values(stat.evidence ?? {})
      .sort((a, b) => b.lastAt - a.lastAt)
      .slice(0, 8);
    const missed = samples.filter((e) => e.score < 1).length;
    if (samples.length >= 3) {
      if (missed >= 2)
        add(
          stat.skill,
          Math.round((6 * missed) / samples.length),
          `En ${missed} de tus últimas ${samples.length} posiciones de esta habilidad hubo un error o una pista.`,
        );
    } else if (stat.diagnostic && stat.diagnostic.correct < stat.diagnostic.total) {
      const { correct, total } = stat.diagnostic;
      add(
        stat.skill,
        2 * (1 - correct / total),
        `En el diagnóstico resolviste ${correct} de ${total} en esta habilidad.`,
      );
    }
  }
  const analyzed = games
    .filter(
      (g) =>
        g.opponentType !== 'imported' &&
        g.analyzedMoves?.length &&
        g.movesSan.length === g.analyzedMoves.length,
    )
    .slice(0, 3);
  const counts = new Map<SkillKey, number>();
  for (const game of analyzed) {
    const skills = new Set<SkillKey>();
    for (const move of keyMistakes(game.analyzedMoves!, game.playerColor, 3)) {
      try {
        skills.add(move.learningSkill ?? criticalSkill(move));
      } catch {
        continue;
      }
    }
    for (const skill of skills) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  }
  for (const [skill, count] of counts)
    add(
      skill,
      count * 2,
      `Detecté errores de este tipo en ${count} de tus últimas ${analyzed.length} partidas analizadas contra bots.`,
    );
  const problems = recent.map((e) =>
    e.result === 'Sin partida'
      ? undefined
      : (e.lost ?? 0) >= 2
        ? 'safety'
        : (e.missed ?? 0) > 0
          ? 'checkmate'
          : journal[e.error],
  );
  for (const skill of new Set(problems)) {
    if (!skill) continue;
    const times = problems.filter((s) => s === skill).length;
    add(
      skill,
      times * 2 + (problems.at(-1) === skill ? 2 : 0),
      `Tu diario señala esta dificultad en ${times} de las últimas ${recent.length} sesiones.`,
    );
  }
  if (last && last.score / last.total < 0.6) {
    const prior = days[r.history.length - 1]?.[2];
    const skill = (Object.keys(exercises) as SkillKey[]).find((k) => exercises[k][0] === prior);
    if (skill)
      add(skill, 3, `Resolviste ${last.score} de ${last.total} sin ayuda en la sesión anterior.`);
  }
  const selected = [...weights.entries()].sort((a, b) => b[1].points - a[1].points)[0];
  const skill =
    selected?.[0] ??
    (fallback === 'mate2' || fallback === 'mate3' ? 'checkmate' : undefined) ??
    (Object.keys(exercises) as SkillKey[]).find((s) => exercises[s][0] === fallback) ??
    'tactics';
  const [topic, lesson, prompt] = exercises[skill];
  const lostTwice = recent.length >= 2 && recent.slice(-2).every((e) => e.result === 'Derrota');
  const slow = lostTwice || last?.error === 'Reloj' || r.retries > 0;
  const strong = recent.length >= 2 && recent.slice(-2).every((e) => e.score / e.total >= 0.8);
  return {
    skill,
    topic: selected ? topic : fallback,
    lesson,
    prompt,
    reason:
      selected?.[1].reasons.join(' ') ??
      'Empecemos con el objetivo de hoy. Usaré tus primeros intentos para ajustar el refuerzo.',
    pace: lostTwice
      ? 'Dos derrotas seguidas. Descansa cinco minutos antes de volver al tablero.'
      : last?.error === 'Reloj'
        ? 'Hoy practica sin reloj. Explica tu elección antes de mover.'
        : r.retries
          ? 'Repasa sin presión antes de repetir la prueba.'
          : null,
    level: strong && !slow && (selected?.[1].points ?? 0) < 5 ? 'medium' : 'easy',
    trend:
      recent.length > 1
        ? Math.round(100 * (last!.score / last!.total - recent.at(-2)!.score / recent.at(-2)!.total))
        : null,
  };
}

// Show only legal responses to the played move. A capture is not necessarily a material loss.
export function explainAttempt(fen: string, destination: string, skill: SkillKey) {
  const board = new Chess(fen);
  if (board.isStalemate())
    return 'El rival no tiene jugadas legales y su rey no está en jaque. Es ahogado. Deja una salida antes del remate.';
  const moves = board.moves({ verbose: true });
  const mate = moves.find((m) => m.san.endsWith('#'));
  if (mate)
    return `El rival puede dar mate con ${formatSanEs(mate.san)}. Vuelve atrás y busca cómo impedirlo.`;
  const take = moves
    .filter((m) => m.captured && (m.to === destination || PIECE_VALUES[m.captured] >= 3))
    .sort((a, b) => PIECE_VALUES[b.captured!] - PIECE_VALUES[a.captured!])[0];
  if (take)
    return `El rival puede jugar ${formatSanEs(take.san)} y capturar tu ${PIECE_NAMES_ES[take.captured!]} en ${take.to}. ¿Puedes recuperar el material?`;
  const check = moves.find((m) => m.san.endsWith('+'));
  if (check) return `El rival dispone de ${formatSanEs(check.san)}. ¿Cómo responderías a ese jaque?`;
  return 'Prueba otra continuación. ' + exercises[skill][2];
}
