import {Chess} from 'chess.js';
import type {AcademyPuzzle, SkillKey, SkillProgress} from '../types/index.ts';
import {ACADEMY_PUZZLES} from '../data/puzzles.ts';
import index from '../data/trainingIndex.json';
import {expandRow, type TrainingPack} from './trainingPacks.ts';
export {loadTrainingPacks} from './trainingPacks.ts';
import {puzzleStart} from './puzzleFlow.ts';
import {choosePracticePuzzles, learningFocus} from './learning.ts';

export const TOPICS = [
  ['todos', 'Todos los temas'],
  ['apertura', 'Apertura'],
  ['mate1', 'Mate en 1'],
  ['mate2', 'Mate en 2'],
  ['mate3', 'Mate en 3'],
  ['tactica', 'Táctica'],
  ['defensa', 'Defensa'],
  ['final', 'Finales'],
] as const;
export type ThemeFilter = (typeof TOPICS)[number][0];
export type TrainingPuzzle = AcademyPuzzle & {
  key: string;
  mate: number;
  topic: ThemeFilter;
  defensive?: boolean;
};
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
const metadata: Record<string, (string | number)[]> = index;
export function skillToFilter(skill: SkillKey): ThemeFilter {
  if (skill === 'checkmate') return 'mate1';
  if (skill === 'development') return 'apertura';
  if (skill === 'safety' || skill === 'threats') return 'defensa';
  return skill === 'endgames' ? 'final' : 'tactica';
}
export const topicName = (topic: ThemeFilter) => TOPICS.find(([k]) => k === topic)![1];

export function trainingCatalog(
  bundled: AcademyPuzzle[],
  custom: AcademyPuzzle[],
  packs: TrainingPack[] = [],
) {
  const catalog: TrainingPuzzle[] = [];
  const ids = new Set<string>(),
    keys = new Set<string>();
  function add(p: AcademyPuzzle, start: string, n: number, defensive = false) {
    const key = positionKey(start);
    if (ids.has(p.id) || keys.has(key)) return;
    ids.add(p.id);
    keys.add(key);
    const topic: ThemeFilter =
      n >= 1 && n <= 3
        ? (('mate' + n) as ThemeFilter)
        : n || p.skill === 'checkmate'
          ? 'tactica'
          : skillToFilter(p.skill);
    catalog.push({...p, skill: n ? 'checkmate' : p.skill, topic, key, mate: n, defensive});
  }
  for (const p of ACADEMY_PUZZLES) add(p, p.fen, p.acceptAnyMateInOne ? 1 : 0);
  for (const p of bundled) {
    const row = metadata[p.id];
    if (!row) continue;
    const [start, count, defense] = row;
    add(p, String(start), Number(count));
    if (defense) {
      const check = new Chess(p.fen).isCheck();
      add(
        {
          ...p,
          id: 'def-' + p.id,
          setupMoveUci: undefined,
          skill: 'safety',
          title: check ? 'Escapa del jaque' : 'Evita el mate inmediato',
          solutionMovesUci: [String(defense)],
          acceptAnyMateInOne: false,
          themes: ['Defensa'],
          hint: check
            ? 'Compara cada salida legal. ¿Cuál impide que el rival dé mate en su siguiente turno?'
            : 'Busca el mate en una que amenaza el rival. Considera también los jaques defensivos.',
          explanation:
            'Es la única jugada que evita el mate inmediato. La posición aún puede exigir más defensa.',
        },
        p.fen,
        0,
        true,
      );
    }
  }
  for (const {group, rows} of packs) {
    const mate = group.startsWith('mate') ? Number(group.at(-1)) : 0;
    for (const row of rows) {
      const p = expandRow(group, row);
      add(p, p.fen, mate, row[4] === 'rescue');
    }
  }
  for (const p of custom) {
    const start = puzzleStart(p);
    if (!start) continue;
    // Only trust mate labels that can be checked against the actual board.
    const board = new Chess(start);
    const first = board.move(p.solutionMovesUci[0]);
    add(p, start, first.san.endsWith('#') ? 1 : 0);
  }
  return catalog;
}
export function matching(pool: TrainingPuzzle[], filter: ThemeFilter, level: string) {
  return pool.filter(
    (p) =>
      (filter === 'todos' || p.topic === filter) &&
      (level === 'all' ||
        (level === 'easy'
          ? p.rating < 800
          : level === 'medium'
            ? p.rating >= 800 && p.rating < 1200
            : p.rating >= 1200)),
  );
}
export function unseen(pool: TrainingPuzzle[], seen: Set<string>, solved: string[]) {
  const done = new Set(solved);
  return pool.filter((p) => !seen.has(p.key) && !done.has(p.id));
}
export function makeDeck(pool: TrainingPuzzle[], previous?: string, random = Math.random) {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // Alternate themes in mixed practice. Inside a theme vary the pattern or side.
  for (let i = 0; i < shuffled.length; i++) {
    const prev = shuffled[i - 1];
    if (!prev) {
      if (shuffled.length > 1 && shuffled[0].key === previous)
        [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
      continue;
    }
    let best = i,
      score = -1;
    for (let j = i; j < shuffled.length && j < i + 12; j++) {
      const p = shuffled[j];
      const points =
        4 * Number(prev.topic !== p.topic) +
        2 * Number(prev.title !== p.title) +
        Number(prev.key.includes(' w ') !== p.key.includes(' w '));
      if (points > score) {
        score = points;
        best = j;
      }
    }
    [shuffled[i], shuffled[best]] = [shuffled[best], shuffled[i]];
  }
  return shuffled;
}
export function practiceDeck(pool: TrainingPuzzle[], skill: SkillKey, stats: SkillProgress[]) {
  const picks = choosePracticePuzzles(makeDeck(pool), skill, stats, [], 5);
  return picks.map((p) => p as TrainingPuzzle);
}

export function explainTrainingMate(fen: string) {
  const b = new Chess(fen),
    king = b.findPiece({type: 'k', color: b.turn()})[0];
  if (!b.isCheckmate()) return '';
  const attacker = b.turn() === 'w' ? 'b' : 'w';
  const checkers = b.attackers(king, attacker);
  const guards = b.attackers(checkers[0], attacker);
  const guarded = guards.length
    ? ' La pieza de ' + checkers[0] + ' está apoyada desde ' + guards.join(' y ') + '.'
    : '';
  return (
    '¡Mate! El rey en ' +
    king +
    ' recibe jaque desde ' +
    checkers.join(' y ') +
    '.' +
    guarded +
    ' No hay escapatoria, captura ni bloqueo legal.'
  );
}

// Start mixed practice with development and tactics near this learner's level.
// Interleave both themes, then keep the entire remaining bank available.
export function mixedDeck(pool: TrainingPuzzle[], stats: SkillProgress[], previous?: string) {
  const shuffled = makeDeck(pool, previous);
  const select = (topic: ThemeFilter, skill: SkillKey) =>
    choosePracticePuzzles(
      shuffled.filter((p) => p.topic === topic),
      skill,
      stats,
      [],
      5,
    ) as TrainingPuzzle[];
  const openings = select('apertura', 'development'),
    tactics = select('tactica', 'tactics');
  const lead: TrainingPuzzle[] = [];
  const tacticsFirst = learningFocus(stats, []).skill === 'tactics';
  for (let i = 0; i < 5; i++) {
    const pair = tacticsFirst ? [tactics[i], openings[i]] : [openings[i], tactics[i]];
    for (const p of pair) if (p) lead.push(p);
  }
  const selected = new Set(lead.map((p) => p.key));
  return [...lead, ...shuffled.filter((p) => !selected.has(p.key))];
}
